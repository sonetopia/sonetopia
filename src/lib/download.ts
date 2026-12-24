import { zipSync } from "fflate"
import type { LyricLine, Lyrics } from "@/lib/lyrics"

export type DownloadFile = { name: string; data: Uint8Array }

const MIME_EXTENSIONS: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/mp4": "m4a",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/ogg": "ogg",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
}

/** File extension for a MIME type, ignoring parameters such as `; charset=`. */
export function extensionForMime(mimeType: string | null | undefined, fallback: string) {
  const type = mimeType?.split(";")[0].trim().toLowerCase() ?? ""
  return MIME_EXTENSIONS[type] ?? fallback
}

/** What the server's MP3 conversion (192 kbps) of an audio will weigh, in bytes. */
export function mp3Size(seconds: number) {
  return (seconds * 192_000) / 8
}

/** Strips characters that no common file system accepts in a name. */
export function safeFileName(name: string, fallback = "sonetopia") {
  const cleaned = [...name]
    .filter((char) => char.charCodeAt(0) >= 32)
    .join("")
    .replace(/[\\/:*?"<>|]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    // a trailing dot or space is dropped by Windows
    .replace(/[. ]+$/, "")
  return cleaned || fallback
}

/** "Artist - Title", or just the title when the artist is unknown. */
export function downloadBaseName(track: { title: string; artist?: string }) {
  const artist = track.artist?.trim()
  return safeFileName(artist ? `${artist} - ${track.title}` : track.title)
}

function timestamp(seconds: number) {
  const centiseconds = Math.round(Math.max(0, seconds) * 100)
  const minutes = Math.floor(centiseconds / 6000)
  const rest = centiseconds - minutes * 6000
  const whole = Math.floor(rest / 100)
  const hundredths = rest % 100
  return `${String(minutes).padStart(2, "0")}:${String(whole).padStart(2, "0")}.${String(hundredths).padStart(2, "0")}`
}

export function toLrc(lines: LyricLine[]) {
  return lines.map((line) => `[${timestamp(line.time)}]${line.text}`).join("\n")
}

export type LyricsExport = { content: string; extension: "lrc" | "txt" }

/** Lyrics as a file: `.lrc` when they are synced, `.txt` when they are not; null when there are none. */
export function lyricsExport(lyrics: Lyrics | null): LyricsExport | null {
  if (!lyrics || lyrics.kind === "instrumental") return null
  if (lyrics.kind === "synced") return { content: toLrc(lyrics.lines), extension: "lrc" }
  return lyrics.text.trim() ? { content: lyrics.text, extension: "txt" } : null
}

/** Several files are bundled into a zip; the audio and covers are already compressed, so they are only stored. */
export function zipFiles(files: DownloadFile[]): Uint8Array<ArrayBuffer> {
  const entries: Record<string, Uint8Array> = {}
  for (const file of files) entries[file.name] = file.data
  return zipSync(entries, { level: 0 }) as Uint8Array<ArrayBuffer>
}

/** Saves a blob by clicking a temporary link (works for cross-origin media too, unlike `<a download href>`). */
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  // the browser needs a moment to start reading the blob
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
