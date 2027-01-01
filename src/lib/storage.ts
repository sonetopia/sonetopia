import { announceSupport } from "@/lib/support"
import { t } from "@/lib/i18n"

export type StorageUsage = {
  usedBytes: number
  maxBytes: number | null
  remainingBytes: number | null
  unlimited: boolean
}

export const MAX_AUDIO_BYTES = 100 * 1024 * 1024
export const MAX_COVER_BYTES = 1 * 1024 * 1024

export const MAX_LYRICS_BYTES = 256 * 1024

export const AUDIO_ACCEPT =
  ".mp3,.m4a,.wav,.ogg,audio/mpeg,audio/mp4,audio/x-m4a,audio/m4a,audio/wav,audio/ogg"
export const COVER_ACCEPT = ".jpg,.jpeg,.jfif,.png,.webp,image/jpeg,image/png,image/webp"

const AUDIO_MIME_TYPES = new Set([
  "audio/mpeg",
  // browsers do not agree on the name of .m4a
  "audio/mp4",
  "audio/x-m4a",
  "audio/m4a",
  "audio/wav",
  "audio/ogg",
])
const AUDIO_EXTENSIONS = new Set(["mp3", "m4a", "wav", "ogg"])
const COVER_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"])
const COVER_EXTENSIONS = new Set(["jpg", "jpeg", "jfif", "png", "webp"])

const STORAGE_UNITS = ["B", "KB", "MB", "GB", "TB"]

function extensionOf(name: string) {
  return name.toLowerCase().split(".").pop() ?? ""
}

export function formatBytes(bytes?: number | null) {
  if (bytes == null) return t("Unknown")
  if (bytes <= 0) return "0 B"

  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < STORAGE_UNITS.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value.toFixed(unit > 1 ? 1 : 0)} ${STORAGE_UNITS[unit]}`
}

export function audioFileError(file: File) {
  if (file.size === 0) return t("{name} - file is empty", { name: file.name })
  if (
    !AUDIO_MIME_TYPES.has(file.type.toLowerCase()) ||
    !AUDIO_EXTENSIONS.has(extensionOf(file.name))
  ) {
    return t("{name} - use an MP3, M4A, WAV, or OGG audio file", { name: file.name })
  }
  if (file.size > MAX_AUDIO_BYTES) return t("{name} - larger than 100 MB", { name: file.name })
  return null
}

export function coverFileError(file: File) {
  if (
    !COVER_MIME_TYPES.has(file.type.toLowerCase()) ||
    !COVER_EXTENSIONS.has(extensionOf(file.name))
  ) {
    return t("{name} - use a JPEG, PNG, or WebP image", { name: file.name })
  }
  if (file.size > MAX_COVER_BYTES) return t("{name} - larger than 1 MB", { name: file.name })
  return null
}

export const LYRICS_ACCEPT = ".lrc,.txt"

export function lyricsFileError(file: File) {
  if (file.size === 0) return t("{name} - file is empty", { name: file.name })
  const extension = extensionOf(file.name)
  if (extension !== "lrc" && extension !== "txt") {
    return t("{name} - use a .lrc or .txt file", { name: file.name })
  }
  if (file.size > MAX_LYRICS_BYTES) return t("{name} - larger than 256 KB", { name: file.name })
  return null
}

export function storageQuotaError(usage: StorageUsage, neededBytes: number) {
  if (usage.unlimited) return null

  const remaining =
    usage.remainingBytes ?? Math.max(0, (usage.maxBytes ?? 0) - usage.usedBytes)
  if (neededBytes <= remaining) return null

  // Running out of room is also a moment to explain, kindly, why and how to help.
  announceSupport("storage")

  return t("Not enough storage. This upload needs {needed}, but only {remaining} is available.", {
    needed: formatBytes(neededBytes),
    remaining: formatBytes(remaining),
  })
}
