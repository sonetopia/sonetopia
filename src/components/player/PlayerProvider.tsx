import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { getAudio, mediaUrl } from "@/api/audio"
import { notify } from "@/components/ui/notification-toast"
import {
  createEqualizerGraph,
  loadEqualizer,
  saveEqualizer,
  type EqualizerGraph,
  type EqualizerSettings,
} from "@/lib/equalizer"
import { artistName, AUDIO_KINDS, useLibrary, type Track } from "@/lib/library"
import { shuffleWithFirst, stepIndex, type RepeatMode } from "@/lib/playback"
import { loadJSON, saveJSON } from "@/lib/persist"
import { useCoverUrl } from "@/lib/covers"
import { useAuth } from "@/lib/auth"
import { t, useLang } from "@/lib/i18n"

type PlayerPrefs = {
  volume: number
  repeat: RepeatMode
  shuffle: boolean
}

const DEFAULT_PREFS: PlayerPrefs = { volume: 1, repeat: "off", shuffle: false }
const PLAYER_KEY = "sonetopia:player"
const QUEUE_KEY = "sonetopia:queue"

/** Sound is only on or off, so a level saved while there was still a slider counts as on. */
function loadPrefs(): PlayerPrefs {
  const prefs = loadJSON<PlayerPrefs>(PLAYER_KEY, DEFAULT_PREFS)
  return { ...prefs, volume: prefs.volume === 0 ? 0 : 1 }
}

const SIGNED_URL_REFRESH_MARGIN_MS = 60_000
/** Cap on how long a URL must stay valid; longer audio relies on error recovery instead. */
const MAX_PLAY_WINDOW_MS = 30 * 60_000
const MAX_RECOVERY_ATTEMPTS = 3
const SLEEP_FADE_MS = 10_000

/**
 * Signed media URLs carry their expiry in `expires` (epoch seconds). The browser keeps issuing
 * Range requests against the same URL while a track plays, so a URL that expires mid-track
 * stalls playback: callers ask for enough validity to cover the track.
 */
function signedUrlExpiresAt(url: string) {
  try {
    const expires = new URL(url, window.location.href).searchParams.get("expires")
    return expires ? Number(expires) * 1000 : null
  } catch {
    return null
  }
}

function signedUrlExpired(url: string, minValidMs = SIGNED_URL_REFRESH_MARGIN_MS) {
  if (!url) return true
  const expiresAt = signedUrlExpiresAt(url)
  if (expiresAt === null) return false
  return !Number.isFinite(expiresAt) || expiresAt <= Date.now() + minValidMs
}

/**
 * Shortest lifetime the API has handed out. The play window never asks for more than a fresh URL
 * can give, otherwise every fresh URL would look expired and be fetched again in a loop.
 */
let urlLifetimeMs = Infinity

function noteUrlLifetime(url: string) {
  const expiresAt = signedUrlExpiresAt(url)
  if (expiresAt !== null && Number.isFinite(expiresAt)) {
    urlLifetimeMs = Math.min(urlLifetimeMs, expiresAt - Date.now())
  }
}

/** How long a signed URL should stay valid to play `track` from the start. */
function playWindowMs(track?: Track) {
  const seconds = track?.duration && track.duration > 0 ? track.duration : 0
  const cap = Math.min(MAX_PLAY_WINDOW_MS, urlLifetimeMs - 2 * SIGNED_URL_REFRESH_MARGIN_MS)
  return Math.max(0, Math.min(seconds * 1000, cap)) + SIGNED_URL_REFRESH_MARGIN_MS
}

export type SleepTimer =
  | { kind: "time"; startedAt: number; endsAt: number }
  | { kind: "track" }
  | null

type QueueSnapshot = {
  userId: string
  tracks: Track[]
  currentIndex: number
}

function loadQueueSnapshot(userId?: string): QueueSnapshot | null {
  if (!userId) return null
  try {
    const raw = sessionStorage.getItem(QUEUE_KEY)
    if (!raw) return null
    const snapshot = JSON.parse(raw) as QueueSnapshot
    if (
      snapshot.userId !== userId ||
      !Array.isArray(snapshot.tracks) ||
      snapshot.tracks.length === 0
    ) {
      return null
    }
    const index = snapshot.currentIndex
    return {
      userId,
      tracks: snapshot.tracks,
      currentIndex:
        typeof index === "number" && index >= 0 && index < snapshot.tracks.length ? index : -1,
    }
  } catch {
    return null
  }
}

type PlayerValue = {
  queue: Track[]
  current?: Track
  currentIndex: number
  isPlaying: boolean
  position: number
  duration: number
  volume: number
  repeat: RepeatMode
  shuffle: boolean
  /** Bumps each time playback asks to surface the full player; the router reacts to it. */
  nowPlayingRequest: number
  requestNowPlaying: () => void
  sleepTimer: SleepTimer
  /** Minutes until playback pauses, "track" to stop after the current one, or null to cancel. */
  setSleepTimer: (value: number | "track" | null) => void
  playTrack: (track: Track) => void
  playTracks: (tracks: Track[], startIndex?: number, shuffleOverride?: boolean) => void
  toggle: () => void
  next: () => void
  previous: () => void
  seek: (seconds: number) => void
  setVolume: (volume: number) => void
  equalizer: EqualizerSettings
  setEqualizer: (patch: Partial<EqualizerSettings>) => void
  toggleShuffle: () => void
  cycleRepeat: () => void
  enqueueNext: (track: Track) => void
  addToQueue: (track: Track) => void
  jumpTo: (index: number) => void
  reorderQueue: (from: number, to: number) => void
  moveInQueue: (index: number, direction: -1 | 1) => void
  removeFromQueue: (index: number) => void
  removeTrackFromQueue: (trackId: string) => void
  clearQueue: () => void
}

const PlayerContext = createContext<PlayerValue | null>(null)

export function PlayerProvider({ children }: { children: ReactNode }) {
  const lang = useLang()
  const { user } = useAuth()
  const { setTrackDuration, trackById } = useLibrary()
  const audioRef = useRef<HTMLAudioElement>(null)
  const loadedRef = useRef<string | null>(null)
  const loadingSrcRef = useRef<string | null>(null)
  const switchingSourceRef = useRef(false)
  const signedUrlsRef = useRef(new Map<string, string>())
  const signedUrlRequestsRef = useRef(new Map<string, Promise<string>>())
  const liveRef = useRef<{ queue: Track[]; currentIndex: number; repeat: RepeatMode }>({
    queue: [],
    currentIndex: -1,
    repeat: "off",
  })
  const isPlayingRef = useRef(false)
  const volumeRef = useRef(DEFAULT_PREFS.volume)
  const sleepRef = useRef<SleepTimer>(null)
  const recoveryRef = useRef({ trackId: "", attempts: 0 })
  const lastTimeRef = useRef({ trackId: "", time: 0 })
  const graphRef = useRef<EqualizerGraph | null>(null)
  /** What the previous audio element was playing when the equalizer switch replaced it. */
  const handoverRef = useRef<{ url: string; time: number } | null>(null)

  const [restoredQueue] = useState(() => loadQueueSnapshot(user?.id))
  const [prefs, setPrefs] = useState<PlayerPrefs>(() =>
    restoredQueue
      ? loadPrefs()
      : { ...loadPrefs(), shuffle: false }
  )
  const [storedQueue, setQueue] = useState<Track[]>(restoredQueue?.tracks ?? [])
  const [currentIndex, setCurrentIndex] = useState(restoredQueue?.currentIndex ?? -1)
  const [isPlaying, setIsPlaying] = useState(false)
  const [playbackSrc, setPlaybackSrc] = useState<{ trackId: string; url: string } | null>(null)
  const [position, setPosition] = useState(0)
  const [duration, setDuration] = useState(0)
  const [nowPlayingRequest, setNowPlayingRequest] = useState(0)
  const requestNowPlaying = useCallback(() => setNowPlayingRequest((n) => n + 1), [])
  const [sleepTimer, setSleepTimerState] = useState<SleepTimer>(null)
  const [equalizer, setEqualizerState] = useState<EqualizerSettings>(loadEqualizer)
  const equalizerRef = useRef(equalizer)

  const { volume, repeat, shuffle } = prefs
  const queue = useMemo(
    () => storedQueue.map((track) => trackById(track.id) ?? track),
    [storedQueue, trackById]
  )
  const current = currentIndex >= 0 ? queue[currentIndex] : undefined
  const currentCoverUrl = useCoverUrl(current)

  useEffect(() => saveJSON(PLAYER_KEY, prefs), [prefs])

  useEffect(() => {
    liveRef.current = { queue, currentIndex, repeat }
  }, [queue, currentIndex, repeat])

  useEffect(() => {
    isPlayingRef.current = isPlaying
  }, [isPlaying])

  useEffect(() => {
    sleepRef.current = sleepTimer
  }, [sleepTimer])

  /**
   * Starts the element. A rejected play() only means "stopped" when the browser refused it
   * (autoplay / background policy); load failures are handled by `recoverFromError`.
   */
  const playAudio = useCallback((audio: HTMLAudioElement) => {
    // Built on the first play rather than at load: browsers only start audio after a user action.
    if (equalizerRef.current.enabled) {
      graphRef.current ??= createEqualizerGraph(audio, equalizerRef.current.gains)
      graphRef.current.resume()
    }
    void audio.play().catch((cause: unknown) => {
      if (cause instanceof DOMException && cause.name === "NotAllowedError") setIsPlaying(false)
    })
  }, [])

  useEffect(() => {
    try {
      if (!user?.id || storedQueue.length === 0) {
        sessionStorage.removeItem(QUEUE_KEY)
        return
      }
      sessionStorage.setItem(
        QUEUE_KEY,
        JSON.stringify({
          userId: user.id,
          tracks: storedQueue.map((track) => ({ ...track, coverUrl: undefined })),
          currentIndex,
        })
      )
    } catch {
      // storage disabled or full; playback keeps working without reload persistence
    }
  }, [storedQueue, currentIndex, user?.id])

  const updatePrefs = useCallback(
    (patch: Partial<PlayerPrefs>) => setPrefs((prev) => ({ ...prev, ...patch })),
    []
  )

  const getSignedUrl = useCallback((trackId: string, minValidMs?: number) => {
    const cached = signedUrlsRef.current.get(trackId)
    if (cached && !signedUrlExpired(cached, minValidMs)) return Promise.resolve(cached)
    if (cached) signedUrlsRef.current.delete(trackId)

    const pending = signedUrlRequestsRef.current.get(trackId)
    if (pending) return pending

    const request = getAudio(trackId)
      .then((fresh) => {
        const url = mediaUrl(fresh.signedUrl)
        if (!url) throw new Error(t("Could not resolve the audio URL"))
        noteUrlLifetime(url)
        signedUrlsRef.current.set(trackId, url)
        return url
      })
      .finally(() => signedUrlRequestsRef.current.delete(trackId))

    signedUrlRequestsRef.current.set(trackId, request)
    return request
  }, [])

  const playTracks = useCallback(
    (tracks: Track[], startIndex = 0, shuffleOverride = shuffle) => {
      if (tracks.length === 0) return
      // surface the full player when playback starts from an empty state
      if (currentIndex < 0) requestNowPlaying()
      setQueue(shuffleOverride ? shuffleWithFirst(tracks, startIndex) : tracks)
      setCurrentIndex(shuffleOverride ? 0 : startIndex)
      setIsPlaying(true)
    },
    [shuffle, currentIndex, requestNowPlaying]
  )

  const playTrack = useCallback((track: Track) => playTracks([track], 0), [playTracks])

  /**
   * Move to `target` and start its audio *synchronously* when the signed URL is already
   * cached. iOS suspends a backgrounded page shortly after its audio stops, so waiting for a
   * React render + effect (or a network round trip) between tracks can freeze the queue until
   * the app is reopened. Starting the next source inside the same task as the `ended` event or
   * the lock-screen action keeps the audio session alive.
   */
  const goTo = useCallback((target: number) => {
    const { queue: liveQueue } = liveRef.current
    const track = liveQueue[target]
    const audio = audioRef.current
    const url = track ? signedUrlsRef.current.get(track.id) : undefined

    if (track) {
      recoveryRef.current = { trackId: track.id, attempts: 0 }
      lastTimeRef.current = { trackId: track.id, time: 0 }
    }
    if (audio && track && url && !signedUrlExpired(url, playWindowMs(track))) {
      loadedRef.current = `${track.id}:${url}`
      loadingSrcRef.current = null
      switchingSourceRef.current = true
      audio.src = url
      audio.currentTime = 0
      playAudio(audio)
      setPlaybackSrc({ trackId: track.id, url })
      setPosition(0)
      setDuration(track.duration || 0)
    }

    liveRef.current = { ...liveRef.current, currentIndex: target }
    setCurrentIndex(target)
    setIsPlaying(true)
  }, [playAudio])

  const next = useCallback(() => {
    const { queue: liveQueue, currentIndex: index, repeat: mode } = liveRef.current
    const target = stepIndex(liveQueue.length, index, 1, mode)
    if (target === -1) {
      setIsPlaying(false)
      return
    }
    goTo(target)
  }, [goTo])

  const previous = useCallback(() => {
    const audio = audioRef.current
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0
      return
    }
    const { queue: liveQueue, currentIndex: index, repeat: mode } = liveRef.current
    const target = stepIndex(liveQueue.length, index, -1, mode)
    if (target === -1) {
      if (audio) audio.currentTime = 0
      return
    }
    goTo(target)
  }, [goTo])

  const toggle = useCallback(() => {
    if (currentIndex === -1) return
    setIsPlaying((prev) => !prev)
  }, [currentIndex])

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current
    if (!audio) return
    audio.currentTime = seconds
    setPosition(seconds)
  }, [])

  // Signed URLs are requested only when a track is actually played.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    if (!current) {
      loadedRef.current = null
      loadingSrcRef.current = null
      audio.removeAttribute("src")
      return
    }

    if (!isPlaying) {
      audio.pause()
      return
    }

    // A source that is already playing only needs the usual margin; anything that is about to
    // (re)start needs to outlive the track.
    const minValidMs = audio.paused ? playWindowMs(current) : SIGNED_URL_REFRESH_MARGIN_MS
    const cachedUrl = signedUrlsRef.current.get(current.id)
    const usableUrl =
      playbackSrc?.trackId === current.id && !signedUrlExpired(playbackSrc.url, minValidMs)
        ? playbackSrc.url
        : cachedUrl && !signedUrlExpired(cachedUrl, minValidMs)
          ? cachedUrl
          : null

    if (!usableUrl) {
      if (loadingSrcRef.current === current.id) return
      loadingSrcRef.current = current.id
      void getSignedUrl(current.id, minValidMs)
        .then((url) => setPlaybackSrc({ trackId: current.id, url }))
        .catch(() => {
          loadingSrcRef.current = null
          setIsPlaying(false)
        })
      return
    }

    loadingSrcRef.current = null
    const loadKey = `${current.id}:${usableUrl}`
    if (loadedRef.current !== loadKey) {
      const sameTrack = loadedRef.current?.startsWith(`${current.id}:`) ?? false
      const resumeAt = sameTrack ? audio.currentTime : 0
      loadedRef.current = loadKey
      switchingSourceRef.current = true
      audio.src = usableUrl
      audio.currentTime = resumeAt
      if (!sameTrack) {
        recoveryRef.current = { trackId: current.id, attempts: 0 }
        lastTimeRef.current = { trackId: current.id, time: 0 }
        setPosition(0)
        setDuration(current.duration || 0)
      }
    }
    if (audio.paused) playAudio(audio)
  }, [current, isPlaying, playbackSrc, getSignedUrl, playAudio])

  // Prefetch a few upcoming URLs while playback is active so an ended track can
  // advance immediately, even when the page is in the background.
  useEffect(() => {
    if (!isPlaying || !current) return
    let index = currentIndex
    for (let count = 0; count < 3; count++) {
      const target = stepIndex(queue.length, index, 1, repeat)
      if (target === -1 || target === currentIndex) break
      void getSignedUrl(queue[target].id, playWindowMs(queue[target])).catch(() => {})
      index = target
    }
  }, [current, currentIndex, getSignedUrl, isPlaying, queue, repeat])

  useEffect(() => {
    const resume = () => {
      const audio = audioRef.current
      if (document.visibilityState === "visible" && isPlaying) graphRef.current?.resume()
      if (
        document.visibilityState !== "visible" ||
        !isPlaying ||
        !audio?.paused ||
        audio.ended ||
        !audio.src
      ) {
        return
      }
      playAudio(audio)
    }
    document.addEventListener("visibilitychange", resume)
    return () => document.removeEventListener("visibilitychange", resume)
  }, [isPlaying, playAudio])

  // iOS uses the audio session type to decide whether playback may continue
  // when the PWA is backgrounded or the screen is locked.
  useEffect(() => {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
    if (!session) return
    try {
      session.type = "playback"
    } catch {
      // older WebKit builds do not allow changing the session type
    }
    return () => {
      try {
        session.type = "auto"
      } catch {
        // ignore cleanup failures
      }
    }
  }, [])

  const setEqualizer = useCallback((patch: Partial<EqualizerSettings>) => {
    const next = { ...equalizerRef.current, ...patch }
    equalizerRef.current = next
    saveEqualizer(next)
    graphRef.current?.setGains(next.gains)
    setEqualizerState(next)
  }, [])

  // An element can neither leave the equalizer once routed through it nor become CORS-enabled
  // while loaded, so the switch swaps the <audio> element (its `key`) and the new one continues
  // where the old one was.
  useLayoutEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.volume = volumeRef.current
    const handover = handoverRef.current
    handoverRef.current = null
    if (handover) {
      switchingSourceRef.current = true
      audio.src = handover.url
      audio.currentTime = handover.time
      if (isPlayingRef.current) playAudio(audio)
    }
    return () => {
      if (audio.hasAttribute("src")) {
        handoverRef.current = { url: audio.src, time: audio.currentTime || lastTimeRef.current.time }
      }
      audio.pause()
      audio.removeAttribute("src")
      audio.load()
      graphRef.current?.close()
      graphRef.current = null
    }
  }, [equalizer.enabled, playAudio])

  useEffect(() => {
    volumeRef.current = volume
    const audio = audioRef.current
    if (audio) audio.volume = volume
  }, [volume])

  /**
   * A failed load or a broken stream (expired signature, network drop, a Wi-Fi/cellular switch)
   * leaves the element in an error state that never retries on its own. Fetch a fresh URL and
   * continue from the same spot, a few times per track.
   */
  const recoverFromError = useCallback(() => {
    const audio = audioRef.current
    const { queue: liveQueue, currentIndex: index } = liveRef.current
    const track = liveQueue[index]
    if (!audio?.error || !track || audio.error.code === MediaError.MEDIA_ERR_ABORTED) return

    const attempts = recoveryRef.current
    if (attempts.trackId !== track.id) recoveryRef.current = { trackId: track.id, attempts: 0 }
    if (recoveryRef.current.attempts >= MAX_RECOVERY_ATTEMPTS) {
      // The equalizer needs CORS headers that plain playback does without, so try without it.
      if (equalizerRef.current.enabled) {
        setEqualizer({ enabled: false })
        notify.error(t("The equalizer was turned off"), t("This audio could not be played through it."))
        return
      }
      setIsPlaying(false)
      return
    }
    recoveryRef.current.attempts += 1

    const resumeAt =
      lastTimeRef.current.trackId === track.id ? lastTimeRef.current.time : audio.currentTime || 0
    signedUrlsRef.current.delete(track.id)
    void getSignedUrl(track.id, playWindowMs(track))
      .then((url) => {
        const live = liveRef.current
        if (live.queue[live.currentIndex]?.id !== track.id) return
        loadedRef.current = `${track.id}:${url}`
        loadingSrcRef.current = null
        switchingSourceRef.current = true
        audio.src = url
        audio.currentTime = resumeAt
        if (isPlayingRef.current) playAudio(audio)
        setPlaybackSrc({ trackId: track.id, url })
      })
      .catch(() => setIsPlaying(false))
  }, [getSignedUrl, playAudio, setEqualizer])

  const stopForSleep = useCallback(() => {
    const audio = audioRef.current
    if (audio) {
      audio.pause()
      audio.volume = volumeRef.current
    }
    sleepRef.current = null
    setSleepTimerState(null)
    setIsPlaying(false)
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "paused"
  }, [])

  const setSleepTimer = useCallback((value: number | "track" | null) => {
    const now = Date.now()
    const timer: SleepTimer =
      value === null
        ? null
        : value === "track"
          ? { kind: "track" }
          : { kind: "time", startedAt: now, endsAt: now + value * 60_000 }
    sleepRef.current = timer
    setSleepTimerState(timer)
    // undo a fade that was in progress
    const audio = audioRef.current
    if (audio) audio.volume = volumeRef.current
  }, [])

  /** Runs on every timeupdate: timeupdate keeps firing in a backgrounded tab, timers may not. */
  const tickSleepTimer = useCallback(
    (audio: HTMLAudioElement) => {
      const timer = sleepRef.current
      if (timer?.kind !== "time") return
      const left = timer.endsAt - Date.now()
      if (left <= 0) stopForSleep()
      // iOS ignores element volume, so the fade only happens elsewhere; the stop still works
      else if (left < SLEEP_FADE_MS) audio.volume = volumeRef.current * (left / SLEEP_FADE_MS)
    },
    [stopForSleep]
  )

  // Backup for when nothing is playing (no timeupdate): end the timer on time anyway.
  useEffect(() => {
    if (sleepTimer?.kind !== "time") return
    const id = window.setTimeout(stopForSleep, Math.max(0, sleepTimer.endsAt - Date.now()))
    return () => window.clearTimeout(id)
  }, [sleepTimer, stopForSleep])

  const handleEnded = useCallback(() => {
    if (sleepRef.current?.kind === "track") {
      stopForSleep()
      return
    }
    next()
  }, [next, stopForSleep])

  // OS / lock-screen controls keep working while the tab is in the background
  useEffect(() => {
    if (!("mediaSession" in navigator)) return
    if (!current) {
      navigator.mediaSession.metadata = null
      return
    }
    navigator.mediaSession.metadata = new MediaMetadata({
      title: current.title,
      artist: artistName(current.artist),
      album: t(AUDIO_KINDS[current.kind].label),
      artwork: currentCoverUrl
        ? [{ src: currentCoverUrl }]
        : [
            { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
            { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          ],
    })
    // Drive the element directly: after an interruption (call, Siri, another app) iOS pauses the
    // audio while `isPlaying` may still be true, so only flipping state would do nothing.
    navigator.mediaSession.setActionHandler("play", () => {
      const audio = audioRef.current
      if (audio?.src && audio.paused) playAudio(audio)
      setIsPlaying(true)
    })
    navigator.mediaSession.setActionHandler("pause", () => {
      audioRef.current?.pause()
      setIsPlaying(false)
    })
    navigator.mediaSession.setActionHandler("nexttrack", next)
    navigator.mediaSession.setActionHandler("previoustrack", previous)
    navigator.mediaSession.setActionHandler("seekto", (details) => {
      if (typeof details.seekTime === "number") seek(details.seekTime)
    })
    const actions = ["play", "pause", "nexttrack", "previoustrack", "seekto"] as const
    return () => {
      for (const action of actions) navigator.mediaSession.setActionHandler(action, null)
    }
  }, [current, currentCoverUrl, next, previous, seek, playAudio, lang])

  useEffect(() => {
    if ("mediaSession" in navigator) {
      navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused"
    }
  }, [isPlaying])

  // Lets the lock screen show progress; coarse updates are enough (and cheap in background).
  useEffect(() => {
    if (!("mediaSession" in navigator) || !current || !(duration > 0)) return
    try {
      navigator.mediaSession.setPositionState({
        duration,
        position: Math.min(Math.max(position, 0), duration),
        playbackRate: 1,
      })
    } catch {
      // some browsers reject inconsistent values while metadata loads
    }
  }, [current, duration, position])

  const setVolume = useCallback(
    (value: number) => updatePrefs({ volume: Math.min(1, Math.max(0, value)) }),
    [updatePrefs]
  )

  const toggleShuffle = useCallback(() => {
    if (!shuffle && currentIndex >= 0) {
      setQueue(shuffleWithFirst(queue, currentIndex))
      setCurrentIndex(0)
    }
    updatePrefs({ shuffle: !shuffle })
  }, [shuffle, queue, currentIndex, updatePrefs])

  const cycleRepeat = useCallback(
    () => updatePrefs({ repeat: repeat === "off" ? "all" : repeat === "all" ? "one" : "off" }),
    [repeat, updatePrefs]
  )

  const enqueueNext = useCallback(
    (track: Track) => {
      if (queue.length === 0 || currentIndex < 0) {
        setQueue([track])
        setCurrentIndex(0)
        setIsPlaying(true)
        return
      }
      setQueue((prev) => {
        const copy = [...prev]
        copy.splice(currentIndex + 1, 0, track)
        return copy
      })
    },
    [currentIndex, queue.length]
  )

  const addToQueue = useCallback((track: Track) => {
    setQueue((prev) => [...prev, track])
    setCurrentIndex((prevIndex) => (prevIndex === -1 ? 0 : prevIndex))
    setIsPlaying(true)
  }, [])

  const jumpTo = useCallback((index: number) => {
    setCurrentIndex(index)
    setIsPlaying(true)
  }, [])

  const reorderQueue = useCallback(
    (from: number, to: number) => {
      if (from === to || from < 0 || to < 0 || from >= queue.length || to >= queue.length) return

      setQueue((prev) => {
        const copy = [...prev]
        const [moved] = copy.splice(from, 1)
        copy.splice(to, 0, moved)
        return copy
      })
      setCurrentIndex((prevIndex) => {
        if (prevIndex === from) return to
        if (from < prevIndex && to >= prevIndex) return prevIndex - 1
        if (from > prevIndex && to <= prevIndex) return prevIndex + 1
        return prevIndex
      })
    },
    [queue.length]
  )

  const moveInQueue = useCallback(
    (index: number, direction: -1 | 1) => reorderQueue(index, index + direction),
    [reorderQueue]
  )

  const removeFromQueue = useCallback(
    (index: number) => {
      setQueue((prev) => prev.filter((_, i) => i !== index))
      if (index === currentIndex) {
        setCurrentIndex(-1)
        setIsPlaying(false)
      } else if (index < currentIndex) {
        setCurrentIndex((prev) => prev - 1)
      }
    },
    [currentIndex]
  )

  const removeTrackFromQueue = useCallback(
    (trackId: string) => {
      const removedIndex = storedQueue.findIndex((track) => track.id === trackId)
      if (removedIndex === -1) return

      const nextQueue = storedQueue.filter((track) => track.id !== trackId)
      const wasCurrent = storedQueue[currentIndex]?.id === trackId
      setQueue(nextQueue)
      signedUrlsRef.current.delete(trackId)
      signedUrlRequestsRef.current.delete(trackId)

      if (wasCurrent) {
        if (nextQueue.length === 0) {
          setCurrentIndex(-1)
          setIsPlaying(false)
          return
        }
        setCurrentIndex(Math.min(removedIndex, nextQueue.length - 1))
        return
      }

      const removedBeforeCurrent = storedQueue
        .slice(0, currentIndex)
        .filter((track) => track.id === trackId).length
      if (removedBeforeCurrent > 0) setCurrentIndex(currentIndex - removedBeforeCurrent)
    },
    [currentIndex, storedQueue]
  )

  const clearQueue = useCallback(() => {
    setQueue([])
    setCurrentIndex(-1)
    setIsPlaying(false)
    updatePrefs({ shuffle: false })
  }, [updatePrefs])

  const value = useMemo<PlayerValue>(
    () => ({
      queue,
      current,
      currentIndex,
      isPlaying,
      position,
      duration,
      volume,
      repeat,
      shuffle,
      nowPlayingRequest,
      requestNowPlaying,
      sleepTimer,
      setSleepTimer,
      playTrack,
      playTracks,
      toggle,
      next,
      previous,
      seek,
      setVolume,
      equalizer,
      setEqualizer,
      toggleShuffle,
      cycleRepeat,
      enqueueNext,
      addToQueue,
      jumpTo,
      reorderQueue,
      moveInQueue,
      removeFromQueue,
      removeTrackFromQueue,
      clearQueue,
    }),
    [
      queue,
      current,
      currentIndex,
      isPlaying,
      position,
      duration,
      volume,
      repeat,
      shuffle,
      nowPlayingRequest,
      requestNowPlaying,
      sleepTimer,
      setSleepTimer,
      playTrack,
      playTracks,
      toggle,
      next,
      previous,
      seek,
      setVolume,
      equalizer,
      setEqualizer,
      toggleShuffle,
      cycleRepeat,
      enqueueNext,
      addToQueue,
      jumpTo,
      reorderQueue,
      moveInQueue,
      removeFromQueue,
      removeTrackFromQueue,
      clearQueue,
    ]
  )

  const learnDuration = (total: number) => {
    if (!Number.isFinite(total)) return
    setDuration(total)
    if (current && Math.abs(total - current.duration) > 1) setTrackDuration(current.id, total)
  }

  return (
    <PlayerContext.Provider value={value}>
      {children}
      <audio
        key={equalizer.enabled ? "equalizer" : "plain"}
        ref={audioRef}
        crossOrigin={equalizer.enabled ? "anonymous" : undefined}
        loop={repeat === "one" && sleepTimer?.kind !== "track"}
        preload="auto"
        onTimeUpdate={(event) => {
          const audio = event.currentTarget
          if (audio !== audioRef.current) return
          setPosition(audio.currentTime)
          if (current) lastTimeRef.current = { trackId: current.id, time: audio.currentTime }
          tickSleepTimer(audio)
        }}
        onLoadedMetadata={(event) => learnDuration(event.currentTarget.duration)}
        // The length of some files is a guess at first. Chrome corrects it while they play, in
        // hundreds of tiny steps, so only what adds up to a second counts.
        onDurationChange={(event) => {
          const total = event.currentTarget.duration
          if (Math.abs(total - duration) > 1) learnDuration(total)
        }}
        onPlay={() => {
          switchingSourceRef.current = false
          if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "playing"
        }}
        onCanPlay={() => {
          switchingSourceRef.current = false
        }}
        onPause={(event) => {
          const audio = event.currentTarget
          if (audio !== audioRef.current || switchingSourceRef.current || audio.ended) return
          // a failed load also pauses; `recoverFromError` decides whether playback goes on
          if (audio.error) return
          if (document.visibilityState === "hidden") {
            // Keep the intent to play (so returning to the app resumes), but let the lock
            // screen show the real state so its play button works.
            if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "paused"
            return
          }
          setIsPlaying(false)
        }}
        onError={recoverFromError}
        onEnded={handleEnded}
      />
    </PlayerContext.Provider>
  )
}

export function usePlayer() {
  const context = useContext(PlayerContext)
  if (!context) throw new Error("usePlayer harus dipakai di dalam PlayerProvider")
  return context
}
