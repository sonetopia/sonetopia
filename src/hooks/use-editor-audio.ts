import { useCallback, useEffect, useState, useSyncExternalStore } from "react"
import { getAudio, mediaUrl } from "@/api/audio"
import { usePlayer } from "@/components/player/PlayerProvider"
import { t } from "@/lib/i18n"

/** Everything that can change where the audio is or whether it runs. */
const AUDIO_EVENTS = ["play", "pause", "ended", "seeking", "seeked", "loadedmetadata", "emptied"]

class EditorAudio {
  readonly element = new Audio()
  private readonly trackId: string
  private readonly startAt: number
  private onFailed: ((failed: boolean) => void) | null = null
  private recovering = false

  constructor(trackId: string, startAt: number) {
    this.trackId = trackId
    this.startAt = startAt
  }

  /** Loads the song; the returned function lets go of it. */
  open(onFailed: (failed: boolean) => void) {
    this.onFailed = onFailed
    this.element.addEventListener("error", this.recover)
    this.element.addEventListener("canplay", this.recovered)
    this.load(this.startAt).catch(() => this.onFailed?.(true))
    return () => {
      this.onFailed = null
      this.element.removeEventListener("error", this.recover)
      this.element.removeEventListener("canplay", this.recovered)
      this.element.pause()
      this.element.removeAttribute("src")
      this.element.load()
    }
  }

  async play() {
    try {
      if (!this.element.src || this.element.error) await this.load(this.element.currentTime)
      await this.element.play()
    } catch (cause) {
      // pausing before the audio has started also ends up here, and is fine
      if (!(cause instanceof DOMException && cause.name === "AbortError")) this.onFailed?.(true)
    }
  }

  pause() {
    this.element.pause()
  }

  seek(seconds: number) {
    const { duration } = this.element
    const end = Number.isFinite(duration) ? duration : Infinity
    this.element.currentTime = Math.min(end, Math.max(0, seconds))
  }

  setRate(rate: number) {
    // loading resets the rate to the default one
    this.element.defaultPlaybackRate = rate
    this.element.playbackRate = rate
  }

  private async load(at: number) {
    const url = mediaUrl((await getAudio(this.trackId)).signedUrl)
    if (!url) throw new Error(t("Could not resolve the audio URL"))
    // closed in the meantime
    if (!this.onFailed) return
    this.element.preload = "auto"
    this.element.src = url
    this.element.currentTime = at
    this.onFailed(false)
  }

  /** The link to the audio expires; after a long pause a new one picks up at the same spot. */
  private readonly recover = () => {
    if (!this.element.error) return
    if (this.recovering) {
      this.onFailed?.(true)
      return
    }
    this.recovering = true
    const wasPlaying = !this.element.paused
    this.load(this.element.currentTime).then(
      () => (wasPlaying && this.onFailed ? this.play() : undefined),
      () => this.onFailed?.(true)
    )
  }

  private readonly recovered = () => {
    this.recovering = false
  }
}

/**
 * The song for the lyrics editor, apart from the player: the queue cannot move on while someone is
 * half way through a song, and it can play slower.
 */
export function useEditorAudio(trackId: string, startAt: number) {
  const { isPlaying: playerIsPlaying, toggle: togglePlayer } = usePlayer()
  const [song] = useState(() => new EditorAudio(trackId, startAt))
  const [failed, setFailed] = useState(false)

  useEffect(() => song.open(setFailed), [song])

  // e.g. the play key on a keyboard starts the player: two songs at once help nobody
  useEffect(() => {
    if (playerIsPlaying) song.pause()
  }, [song, playerIsPlaying])

  function toggle() {
    if (!song.element.paused) {
      song.pause()
      return
    }
    if (playerIsPlaying) togglePlayer()
    void song.play()
  }

  return { audio: song.element, song, failed, toggle }
}

/**
 * A value read from the audio, checked on every frame while it plays. `read` should return
 * something that rarely changes, such as a line number, since only a change renders.
 */
export function useAudioValue<T extends string | number | boolean>(
  audio: HTMLAudioElement,
  read: (audio: HTMLAudioElement) => T
): T {
  const subscribe = useCallback(
    (onChange: () => void) => {
      let frame = 0
      const update = () => {
        cancelAnimationFrame(frame)
        onChange()
        if (!audio.paused) frame = requestAnimationFrame(update)
      }
      AUDIO_EVENTS.forEach((name) => audio.addEventListener(name, update))
      update()
      return () => {
        cancelAnimationFrame(frame)
        AUDIO_EVENTS.forEach((name) => audio.removeEventListener(name, update))
      }
    },
    [audio]
  )
  return useSyncExternalStore(subscribe, () => read(audio))
}

/** How long the song is in seconds; `fallback` until the audio knows. */
export function useDuration(audio: HTMLAudioElement, fallback: number) {
  const length = useAudioValue(audio, (element) => element.duration || 0)
  return Number.isFinite(length) && length > 0 ? length : fallback
}
