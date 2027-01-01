import { mediaUrl, request } from "@/api/client"
import { t } from "@/lib/i18n"

export type AudioResponse = {
  id: string
  title: string
  type: string | null
  author: string | null
  album: string | null
  year: number | null
  coverVersion: number | null
  mimeType: string | null
  fileSize: number | null
  duration: number | null
  createdAt: string
  updatedAt: string
  signedUrl: string | null
  /** LRCLIB record holding this audio's lyrics. */
  lrclibId?: number | null
  /** True when the user chose `lrclibId` (or "no lyrics") themselves. */
  lyricsPinned?: boolean | null
  /** The user uploaded a lyrics file; it is used instead of `lrclibId`. */
  hasLyricsFile?: boolean | null
  /** Changes whenever the lyrics file is uploaded, replaced or removed. */
  lyricsFileVersion?: number | null
}

export type AudioCoverResponse = {
  id: string
  mimeType: string | null
  fileSize: number | null
  coverVersion: number | null
  signedUrl: string | null
}

export type AudioFields = {
  title: string
  type?: string
  author?: string
  album?: string
  year?: number
  cover?: File
}

export type CreateAudioInput = AudioFields & {
  file: File
  /** Optional .lrc / .txt lyrics file. */
  lyrics?: File
}

export type UpdateAudioInput = AudioFields & {
  file?: File
}

export type FetchedAudioResponse = {
  tempId: string
  title: string | null
  author: string | null
  album: string | null
  year: number | null
  duration: number | null
  mimeType: string | null
  fileSize: number | null
  coverMimeType: string | null
  coverFileSize: number | null
}

export type SearchSource = "youtube_music" | "youtube" | "soundcloud"

export type AudioSearchResult = {
  title: string | null
  url: string
  /** Null for most `youtube_music` results; only known after the audio is fetched. */
  uploader: string | null
  duration: number | null
  thumbnail: string | null
  source: SearchSource
  inLibrary: boolean
  libraryAudioId: string | null
}

export type AudioSearchResponse = {
  /** The source that produced this page; null when nothing was found. */
  source: SearchSource | null
  offset: number
  limit: number
  hasMore: boolean
  results: AudioSearchResult[]
}

export type SearchAudioParams = {
  query: string
  offset?: number
  limit?: number
  /** Pass the previous response's source for every page after the first. */
  source?: SearchSource | null
  signal?: AbortSignal
}

export type CreateAudioFromTempInput = {
  tempId: string
  title: string
  type?: string
  author?: string
  album?: string
  year?: number
}

function toFormData(input: AudioFields & { file?: File; lyrics?: File }) {
  const form = new FormData()
  form.append("title", input.title)
  if (input.file) form.append("audioFile", input.file)
  if (input.cover) form.append("imageCover", input.cover)
  if ("lyrics" in input && input.lyrics) form.append("lyricsFile", input.lyrics)
  if (input.type) form.append("type", input.type)
  if (input.author) form.append("author", input.author)
  if (input.album) form.append("album", input.album)
  if (input.year != null) form.append("year", String(input.year))
  return form
}

export async function listAudio() {
  return (await request<AudioResponse[]>("/audio")) ?? []
}

export async function getAudio(id: string) {
  const data = await request<AudioResponse>(`/audio/${encodeURIComponent(id)}`)
  if (!data) throw new Error(t("Audio {id} not found", { id }))
  return data
}

export async function getAudioCover(id: string) {
  const data = await request<AudioCoverResponse>(`/audio/${encodeURIComponent(id)}/cover`)
  if (!data) throw new Error(t("Cover for {id} not found", { id }))
  return data
}

export async function createAudio(input: CreateAudioInput) {
  const created = await request<AudioResponse>("/audio", { method: "POST", body: toFormData(input) })
  if (!created) throw new Error(t("Upload failed"))
  return created
}

export async function fetchAudioByUrl(url: string, withThumbnail: boolean) {
  const fetched = await request<FetchedAudioResponse>("/audio/fetch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, with_thumbnail: withThumbnail }),
  })
  if (!fetched) throw new Error(t("Could not fetch audio from that URL"))
  return fetched
}

export async function searchAudio({
  query,
  offset = 0,
  limit = 10,
  source,
  signal,
}: SearchAudioParams): Promise<AudioSearchResponse> {
  const params = new URLSearchParams({ q: query, limit: String(limit), offset: String(offset) })
  if (source) params.set("source", source)
  const data = await request<AudioSearchResponse>(`/audio/search?${params}`, { signal })
  return {
    source: data?.source ?? null,
    offset: data?.offset ?? offset,
    limit: data?.limit ?? limit,
    hasMore: data?.hasMore ?? false,
    results: data?.results ?? [],
  }
}

export async function createAudioFromTemp(input: CreateAudioFromTempInput) {
  const created = await request<AudioResponse>("/audio", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  })
  if (!created) throw new Error(t("Could not save the fetched audio"))
  return created
}

export async function updateAudio(id: string, input: UpdateAudioInput) {
  const updated = await request<AudioResponse>(`/audio/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: toFormData(input),
  })
  if (!updated) throw new Error(t("Update failed"))
  return updated
}

export type AudioLyricsInput = {
  lrclibId: number | null
  pinned: boolean
}

export async function updateAudioLyrics(id: string, input: AudioLyricsInput) {
  const updated = await request<AudioResponse>(`/audio/${encodeURIComponent(id)}/lyrics`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  })
  if (!updated) throw new Error(t("Could not save the lyrics choice"))
  return updated
}

export async function deleteAudioCover(id: string) {
  const updated = await request<AudioResponse>(`/audio/${encodeURIComponent(id)}/cover`, {
    method: "DELETE",
  })
  if (!updated) throw new Error(t("Could not remove the cover"))
  return updated
}

export async function uploadAudioLyricsFile(id: string, file: File) {
  const form = new FormData()
  form.append("lyricsFile", file)
  const updated = await request<AudioResponse>(`/audio/${encodeURIComponent(id)}/lyrics-file`, {
    method: "PUT",
    body: form,
  })
  if (!updated) throw new Error(t("Could not save the lyrics file"))
  return updated
}

export async function deleteAudioLyricsFile(id: string) {
  const updated = await request<AudioResponse>(`/audio/${encodeURIComponent(id)}/lyrics-file`, {
    method: "DELETE",
  })
  if (!updated) throw new Error(t("Could not remove the lyrics file"))
  return updated
}

export type AudioLyricsFile = { content: string; version: number | null }

export async function getAudioLyricsFile(id: string) {
  const data = await request<AudioLyricsFile>(`/audio/${encodeURIComponent(id)}/lyrics-file`)
  if (!data) throw new Error(t("Lyrics file not found"))
  return data
}

export async function deleteAudio(id: string) {
  await request<unknown>(`/audio/${encodeURIComponent(id)}`, { method: "DELETE" })
}

export { mediaUrl }
