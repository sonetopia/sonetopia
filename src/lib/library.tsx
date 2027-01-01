import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import {
  AudioLines,
  BookOpen,
  Guitar,
  Mic,
  Music,
  Waves,
  type LucideIcon,
} from "lucide-react"
import {
  createAudio,
  createAudioFromTemp,
  deleteAudio,
  listAudio,
  updateAudio,
  updateAudioLyrics,
  type AudioLyricsInput,
  type AudioResponse,
  type UpdateAudioInput,
  uploadAudioLyricsFile,
  deleteAudioLyricsFile,
  deleteAudioCover,
} from "@/api/audio"
import { forgetCover, playlistCoverId } from "@/lib/covers"
import { useAuth } from "@/lib/auth"
import {
  addPlaylistAudio,
  createPlaylist as createPlaylistRequest,
  deletePlaylist as deletePlaylistRequest,
  deletePlaylistCover,
  listPlaylistAudio,
  listPlaylists,
  movePlaylistAudio,
  removePlaylistAudio,
  updatePlaylist as updatePlaylistRequest,
  uploadPlaylistCover,
  type PlaylistResponse,
} from "@/api/playlists"
import { notify } from "@/components/ui/notification-toast"
import { t, useLang, type Message } from "@/lib/i18n"


export type AudioKind =
  | "music"
  | "podcast"
  | "instrumental"
  | "ambience"
  | "audiobook"
  | "other"

export type Track = {
  id: string
  title: string
  artist: string
  album: string
  kind: AudioKind
  duration: number
  tags: string[]
  addedAt: string
  coverVersion?: number
  coverUrl?: string
  /** LRCLIB record holding the lyrics; null with `lyricsPinned` means "has no lyrics". */
  lrclibId?: number | null
  /** The user picked the lyrics (or "no lyrics") themselves; automatic matching stays off. */
  lyricsPinned?: boolean
  /** The user uploaded their own lyrics file; it wins over `lrclibId`. */
  hasLyricsFile?: boolean
  /** Changes whenever that file changes, so cached lyrics are not reused. */
  lyricsFileVersion?: number
}

export type Playlist = {
  id: string
  name: string
  trackIds: string[]
  createdAt: string
  /** Set only when the playlist has its own cover instead of the collage. */
  coverVersion?: number
}

export const AUDIO_KINDS: Record<
  AudioKind,
  { label: Message; icon: LucideIcon; cover: string }
> = {
  music: {
    label: "Music",
    icon: Music,
    cover: "from-amber-200 to-orange-300 text-orange-900/70",
  },
  podcast: {
    label: "Podcast",
    icon: Mic,
    cover: "from-orange-200 to-rose-200 text-rose-900/70",
  },
  instrumental: {
    label: "Instrumental",
    icon: Guitar,
    cover: "from-yellow-100 to-amber-300 text-amber-900/70",
  },
  ambience: {
    label: "Ambience",
    icon: Waves,
    cover: "from-orange-100 to-amber-200 text-amber-800/70",
  },
  audiobook: {
    label: "Audiobook",
    icon: BookOpen,
    cover: "from-amber-100 to-orange-200 text-orange-900/70",
  },
  other: {
    label: "Other",
    icon: AudioLines,
    cover: "from-stone-200 to-amber-200 text-stone-700",
  },
}

/** The kinds for a select, in the chosen language. */
export const kindOptions = () =>
  Object.entries(AUDIO_KINDS).map(([value, meta]) => ({
    value: value as AudioKind,
    label: t(meta.label),
  }))

const UNKNOWN_ARTIST: Message = "Unknown artist"

/** The artist as shown to the user; tracks without one keep the English text in the data. */
export const artistName = (artist: string) =>
  !artist || artist === UNKNOWN_ARTIST ? t(UNKNOWN_ARTIST) : artist

/** `m:ss`, or `h:mm:ss` once the duration passes 59 minutes. */
export function formatDuration(seconds?: number) {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return "--:--"
  const total = Math.round(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = String(total % 60).padStart(2, "0")
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${secs}`
  return `${minutes}:${secs}`
}

export function formatTotalDuration(tracks: Track[]) {
  const seconds = tracks.reduce((sum, track) => sum + (track.duration || 0), 0)
  if (seconds < 3600) return t("{count} min", { count: Math.round(seconds / 60) })
  return t("{hours} h {minutes} min", {
    hours: Math.floor(seconds / 3600),
    minutes: Math.round((seconds % 3600) / 60),
  })
}

const AUDIO_KIND_VALUES = Object.keys(AUDIO_KINDS) as AudioKind[]

function toAudioKind(type: string | null | undefined): AudioKind {
  const normalised = type?.trim().toLowerCase()
  return AUDIO_KIND_VALUES.find((kind) => kind === normalised) ?? "other"
}

function trackFromDetail(audio: AudioResponse): Track {
  return {
    id: audio.id,
    title: audio.title,
    artist: audio.author?.trim() || UNKNOWN_ARTIST,
    album: audio.album?.trim() ?? "",
    kind: toAudioKind(audio.type),
    duration: audio.duration ?? 0,
    tags: [],
    addedAt: audio.createdAt,
    coverVersion: audio.coverVersion ?? undefined,
    lrclibId: audio.lrclibId ?? null,
    lyricsPinned: audio.lyricsPinned ?? false,
    hasLyricsFile: audio.hasLyricsFile ?? false,
    lyricsFileVersion: audio.lyricsFileVersion ?? undefined,
  }
}

function toPlaylist(row: PlaylistResponse, trackIds: string[]): Playlist {
  return {
    id: row.id,
    name: row.title,
    trackIds,
    createdAt: row.createdAt,
    coverVersion: row.coverVersion ?? undefined,
  }
}

async function playlistTrackIds(playlistId: string) {
  const rows = await listPlaylistAudio(playlistId).catch(() => [])
  return rows.map((row) => row.audioId)
}

export type UploadInput = {
  file: File
  title: string
  artist: string
  kind: AudioKind
  album?: string
  year?: number
  cover?: File
  lyrics?: File
}

export type UrlUploadInput = {
  tempId: string
  title: string
  artist: string
  kind: AudioKind
  album?: string
  year?: number
}

type LibraryValue = {
  tracks: Track[]
  playlists: Playlist[]
  loading: boolean
  error: string | null
  trackById: (id: string) => Track | undefined
  tracksByIds: (ids: string[]) => Track[]
  addUploads: (inputs: UploadInput[]) => Promise<number>
  addFetchedUpload: (input: UrlUploadInput) => Promise<string>
  /** Picks up a playlist, and songs in it, that the server added by itself. */
  refreshPlaylist: (id: string) => Promise<void>
  removeTrack: (id: string) => Promise<void>
  setTrackDuration: (id: string, duration: number) => void
  setTrackLyrics: (id: string, input: AudioLyricsInput) => Promise<void>
  removeTrackCover: (id: string) => Promise<void>
  /** Uploads (or, with null, removes) the user's own lyrics file. */
  setTrackLyricsFile: (id: string, file: File | null) => Promise<void>
  updateTrack: (id: string, input: UpdateAudioInput) => Promise<void>
  createPlaylist: (input: { name: string; cover?: File | null }) => Promise<Playlist>
  /** A null `cover` removes the playlist's own cover; leaving it out changes nothing. */
  updatePlaylist: (id: string, patch: { name?: string; cover?: File | null }) => Promise<void>
  deletePlaylist: (id: string) => Promise<void>
  addTrackToPlaylist: (playlistId: string, trackId: string) => Promise<void>
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>
  movePlaylistTrack: (playlistId: string, from: number, to: number) => Promise<void>
}

const LibraryContext = createContext<LibraryValue | null>(null)

export function LibraryProvider({ children }: { children: ReactNode }) {
  useLang()
  const { user } = useAuth()
  const userId = user?.id
  const [tracks, setTracks] = useState<Track[]>([])
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [playlists, setPlaylists] = useState<Playlist[]>([])

  useEffect(() => {
    if (!userId) return

    let cancelled = false

    const audio = listAudio()
      .then((items) => items.map(trackFromDetail))
      .then((apiTracks) => {
        if (cancelled) return
        setTracks(apiTracks)
        setError(null)
      })

    const playlistRows = listPlaylists().then(async (rows) => {
      const memberships = await Promise.all(rows.map((row) => playlistTrackIds(row.id)))
      if (cancelled) return
      setPlaylists(rows.map((row, index) => toPlaylist(row, memberships[index])))
    })

    Promise.all([audio, playlistRows])
      .catch((cause: unknown) => {
        if (cancelled) return
        setTracks([])
        setPlaylists([])
        setError(cause instanceof Error ? cause.message : t("Failed to load your library"))
      })
      .finally(() => {
        if (!cancelled) setLoadedUserId(userId)
      })

    return () => {
      cancelled = true
    }
  }, [userId])

  const addUploads = useCallback(async (inputs: UploadInput[]) => {
    const created: Track[] = []
    const failures: string[] = []
    for (const input of inputs) {
      try {
        const audio = await createAudio({
          file: input.file,
          title: input.title.trim() || input.file.name,
          type: input.kind,
          author: input.artist.trim() || undefined,
          album: input.album?.trim() || undefined,
          year: input.year,
          cover: input.cover,
          lyrics: input.lyrics,
        })
        const track = trackFromDetail(audio)
        created.push(track)
        setTracks((prev) => [track, ...prev])
      } catch (cause) {
        failures.push(`${input.title}: ${cause instanceof Error ? cause.message : t("upload failed")}`)
      }
    }
    if (failures.length > 0) throw new Error(failures.join("; "))
    return created.length
  }, [])

  const addFetchedUpload = useCallback(async (input: UrlUploadInput) => {
    const audio = await createAudioFromTemp({
      tempId: input.tempId,
      title: input.title.trim(),
      type: input.kind,
      author: input.artist.trim() || undefined,
      album: input.album?.trim() || undefined,
      year: input.year,
    })
    const track = trackFromDetail(audio)
    setTracks((prev) => [track, ...prev])
    return track.id
  }, [])

  const refreshPlaylist = useCallback(async (id: string) => {
    const [audio, rows, members] = await Promise.all([
      listAudio(),
      listPlaylists(),
      listPlaylistAudio(id),
    ])
    // Tracks that are here already keep what the app found out about them, such as a missing length.
    setTracks((prev) => {
      const known = new Set(prev.map((track) => track.id))
      const added = audio.filter((item) => !known.has(item.id)).map(trackFromDetail)
      return added.length > 0 ? [...added, ...prev] : prev
    })
    const row = rows.find((item) => item.id === id)
    if (!row) return
    const playlist = toPlaylist(
      row,
      members.map((member) => member.audioId)
    )
    setPlaylists((prev) =>
      prev.some((item) => item.id === id)
        ? prev.map((item) => (item.id === id ? playlist : item))
        : [playlist, ...prev]
    )
  }, [])

  const removeTrack = useCallback(async (id: string) => {
    await deleteAudio(id)
    await forgetCover(id)
    setTracks((prev) => prev.filter((track) => track.id !== id))
    setPlaylists((prev) =>
      prev.map((playlist) =>
        playlist.trackIds.includes(id)
          ? { ...playlist, trackIds: playlist.trackIds.filter((t) => t !== id) }
          : playlist
      )
    )
  }, [])

  const setTrackDuration = useCallback((id: string, duration: number) => {
    setTracks((prev) =>
      prev.map((track) => (track.id === id ? { ...track, duration } : track))
    )
  }, [])

  const setTrackLyrics = useCallback(async (id: string, input: AudioLyricsInput) => {
    const saved = await updateAudioLyrics(id, input)
    setTracks((prev) =>
      prev.map((track) =>
        track.id === id
          ? { ...track, lrclibId: saved.lrclibId ?? null, lyricsPinned: saved.lyricsPinned ?? false }
          : track
      )
    )
  }, [])

  const removeTrackCover = useCallback(async (id: string) => {
    await deleteAudioCover(id)
    await forgetCover(id)
    setTracks((prev) =>
      prev.map((track) =>
        track.id === id ? { ...track, coverVersion: undefined, coverUrl: undefined } : track
      )
    )
  }, [])

  const setTrackLyricsFile = useCallback(async (id: string, file: File | null) => {
    const saved = file ? await uploadAudioLyricsFile(id, file) : await deleteAudioLyricsFile(id)
    setTracks((prev) =>
      prev.map((track) =>
        track.id === id
          ? {
              ...track,
              hasLyricsFile: saved.hasLyricsFile ?? false,
              lyricsFileVersion: saved.lyricsFileVersion ?? undefined,
            }
          : track
      )
    )
  }, [])

  const updateTrack = useCallback(async (id: string, input: UpdateAudioInput) => {
    const updated = trackFromDetail(await updateAudio(id, input))
    setTracks((prev) =>
      prev.map((track) =>
        track.id === id ? { ...updated, duration: updated.duration || track.duration } : track
      )
    )
  }, [])

  const updatePlaylist = useCallback<LibraryValue["updatePlaylist"]>(async (id, patch) => {
    if (patch.name !== undefined) {
      const updated = await updatePlaylistRequest(id, patch.name.trim())
      setPlaylists((prev) =>
        prev.map((playlist) => (playlist.id === id ? { ...playlist, name: updated.title } : playlist))
      )
    }
    if (patch.cover !== undefined) {
      const updated = patch.cover
        ? await uploadPlaylistCover(id, patch.cover)
        : await deletePlaylistCover(id)
      if (!patch.cover) await forgetCover(playlistCoverId(id))
      setPlaylists((prev) =>
        prev.map((playlist) =>
          playlist.id === id
            ? { ...playlist, coverVersion: updated.coverVersion ?? undefined }
            : playlist
        )
      )
    }
  }, [])

  const createPlaylist = useCallback<LibraryValue["createPlaylist"]>(
    async (input) => {
      const created = await createPlaylistRequest(input.name.trim())
      const playlist = toPlaylist(created, [])
      setPlaylists((prev) => [playlist, ...prev])
      if (input.cover) {
        // The playlist exists by now: failing here would have someone create it a second time.
        await updatePlaylist(playlist.id, { cover: input.cover }).catch((cause: unknown) => {
          notify.error(
            t("The playlist was created, but without its cover"),
            cause instanceof Error ? cause.message : undefined
          )
        })
      }
      return playlist
    },
    [updatePlaylist]
  )

  const deletePlaylist = useCallback(async (id: string) => {
    await deletePlaylistRequest(id)
    await forgetCover(playlistCoverId(id))
    setPlaylists((prev) => prev.filter((playlist) => playlist.id !== id))
  }, [])

  const addTrackToPlaylist = useCallback(async (playlistId: string, trackId: string) => {
    await addPlaylistAudio(playlistId, trackId)
    setPlaylists((prev) =>
      prev.map((playlist) =>
        playlist.id === playlistId && !playlist.trackIds.includes(trackId)
          ? { ...playlist, trackIds: [...playlist.trackIds, trackId] }
          : playlist
      )
    )
  }, [])

  const removeTrackFromPlaylist = useCallback(async (playlistId: string, trackId: string) => {
    await removePlaylistAudio(playlistId, trackId)
    setPlaylists((prev) =>
      prev.map((playlist) =>
        playlist.id === playlistId
          ? { ...playlist, trackIds: playlist.trackIds.filter((t) => t !== trackId) }
          : playlist
      )
    )
  }, [])

  // `to` is the 0-based index the track should end up at, same as the API position
  const movePlaylistTrack = useCallback(
    async (playlistId: string, from: number, to: number) => {
      const playlist = playlists.find((item) => item.id === playlistId)
      if (!playlist || to < 0 || to >= playlist.trackIds.length) return
      const audioId = playlist.trackIds[from]
      if (!audioId) return
      await movePlaylistAudio(playlistId, audioId, to)
      setPlaylists((prev) =>
        prev.map((item) => {
          if (item.id !== playlistId) return item
          const trackIds = [...item.trackIds]
          const [moved] = trackIds.splice(from, 1)
          if (moved === undefined) return item
          trackIds.splice(to, 0, moved)
          return { ...item, trackIds }
        })
      )
    },
    [playlists]
  )

  const trackById = useCallback(
    (id: string) => tracks.find((track) => track.id === id),
    [tracks]
  )

  const tracksByIds = useCallback(
    (ids: string[]) =>
      ids.map((id) => tracks.find((track) => track.id === id)).filter(Boolean) as Track[],
    [tracks]
  )

  const value = useMemo<LibraryValue>(
    () => ({
      tracks,
      playlists,
      loading: Boolean(userId) && loadedUserId !== userId,
      error: loadedUserId === userId ? error : null,
      trackById,
      tracksByIds,
      addUploads,
      addFetchedUpload,
      refreshPlaylist,
      removeTrack,
      setTrackDuration,
      setTrackLyrics,
      removeTrackCover,
      setTrackLyricsFile,
      updateTrack,
      createPlaylist,
      updatePlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      movePlaylistTrack,
    }),
    [
      tracks,
      playlists,
      userId,
      loadedUserId,
      error,
      trackById,
      tracksByIds,
      addUploads,
      addFetchedUpload,
      refreshPlaylist,
      removeTrack,
      setTrackDuration,
      setTrackLyrics,
      removeTrackCover,
      setTrackLyricsFile,
      updateTrack,
      createPlaylist,
      updatePlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      movePlaylistTrack,
    ]
  )

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
}

export function useLibrary() {
  const context = useContext(LibraryContext)
  if (!context) throw new Error("useLibrary must be used inside LibraryProvider")
  return context
}
