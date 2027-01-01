import { request } from "@/api/client"
import { t } from "@/lib/i18n"

export type PlaylistSource = "YOUTUBE" | "SPOTIFY"

/** A song of a playlist elsewhere. The API lists it, and gets it back as it is when it is picked. */
export type PlaylistSong = {
  title: string
  author: string | null
  duration: number | null
  /** Null for Spotify: the song is looked up on YouTube when its turn comes. */
  url: string | null
  /** What it will roughly take of the storage, 0 when it is in the library already. */
  estimatedBytes: number
  inLibrary: boolean
}

export type PlaylistPreview = {
  source: PlaylistSource
  title: string
  songs: PlaylistSong[]
  /** The playlist is longer than what is listed. */
  truncated: boolean
  /** How many new songs one import may hold. */
  maxSongs: number
}

export type PlaylistImport = {
  id: string
  playlistId: string
  playlistTitle: string
  total: number
  done: number
  finished: boolean
  /** YouTube refuses the server for now; the import goes on by itself. */
  paused: boolean
  failures: { title: string; author: string | null; error: string }[]
}

const JSON_HEADERS = { "Content-Type": "application/json" }

export async function previewPlaylist(url: string) {
  const preview = await request<PlaylistPreview>("/playlist-imports/preview", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ url }),
  })
  if (!preview) throw new Error(t("Could not read that playlist"))
  return preview
}

export async function startPlaylistImport(input: {
  source: PlaylistSource
  title: string
  songs: PlaylistSong[]
  withThumbnail: boolean
}) {
  const started = await request<PlaylistImport>("/playlist-imports", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(input),
  })
  if (!started) throw new Error(t("Could not start the import"))
  return started
}

export async function listPlaylistImports() {
  return (await request<PlaylistImport[]>("/playlist-imports")) ?? []
}

export async function retryPlaylistImport(id: string) {
  const retried = await request<PlaylistImport>(
    `/playlist-imports/${encodeURIComponent(id)}/retry`,
    { method: "POST" }
  )
  if (!retried) throw new Error(t("Could not start the import"))
  return retried
}

/** Stops an import, or clears a finished one. The playlist and its songs stay. */
export async function deletePlaylistImport(id: string) {
  await request<unknown>(`/playlist-imports/${encodeURIComponent(id)}`, { method: "DELETE" })
}
