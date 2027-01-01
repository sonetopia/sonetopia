import { fill, getLang, t, type Message } from "@/lib/i18n"

/**
 * Indonesian texts for the API's error codes (`ErrorCode` in sonetopia-api). English keeps the
 * message the API sends, and so does any code that is not listed here. `{n}` is the limit or
 * waiting time mentioned in that message.
 */
const ID_ERRORS: Record<string, string> = {
  UNAUTHORIZED: "Silakan masuk untuk melanjutkan.",
  EMAIL_NOT_VERIFIED: "Emailmu belum diverifikasi.",
  VALIDATION_FAILED: "Ada data yang tidak valid. Periksa lalu coba lagi.",
  UNSUPPORTED_AUDIO_FILE: "File itu bukan file audio yang didukung.",
  AUDIO_NOT_IN_PLAYLIST: "Audio ini tidak ada di playlist.",
  AUDIO_NOT_FOUND: "Audio tidak ditemukan.",
  LYRICS_NOT_FOUND: "File lirik tidak ditemukan.",
  SEARCH_QUERY_REQUIRED: "Ketik sesuatu untuk dicari.",
  SEARCH_QUERY_TOO_LONG: "Kata pencarian maksimal {n}.",
  INVALID_OFFSET: "Halaman hasil pencarian tidak valid.",
  SEARCH_UNAVAILABLE: "Pencarian sedang tidak tersedia. Silakan coba lagi nanti.",
  UNKNOWN_SEARCH_SOURCE: "Sumber pencarian tidak dikenal.",
  OAUTH_EMAIL_NOT_VERIFIED: "Email akun itu belum diverifikasi di penyedianya.",
  OAUTH_FAILED: "Gagal masuk lewat penyedia itu. Silakan coba lagi.",
  OAUTH_UNAVAILABLE: "Layanan login itu sedang tidak tersedia.",
  OAUTH_EMAIL_NOT_AVAILABLE: "Akun itu tidak membagikan alamat email.",
  OAUTH_ACCOUNT_CONFLICT: "Email ini sudah terhubung ke akun lain dari penyedia yang sama.",
  STORAGE_QUOTA_EXCEEDED: "Kuota penyimpanan habis.",
  USER_NOT_FOUND: "Pengguna tidak ditemukan.",
  PLAYLIST_NOT_FOUND: "Playlist tidak ditemukan.",
  INVALID_PLAYLIST_POSITION: "Posisi di playlist itu tidak valid.",
  INVALID_REFRESH_TOKEN: "Sesimu sudah berakhir. Silakan masuk lagi.",
  IMPORT_UNAVAILABLE: "Impor sedang tidak tersedia. Silakan coba lagi nanti.",
  IMPORT_TIMED_OUT: "Pengambilan terlalu lama. Coba audio yang lebih pendek atau coba lagi nanti.",
  IMPORT_FAILED: "Audio itu tidak bisa diambil. Coba lagi nanti, atau unggah filenya.",
  AUDIO_TOO_LARGE: "File audio tidak boleh lebih dari {n}.",
  AUDIO_TOO_LONG: "Durasi audio tidak boleh lebih dari {n}.",
  INVALID_URL: "Masukkan URL HTTP atau HTTPS yang valid.",
  URL_HOST_NOT_ALLOWED: "Situs web itu tidak didukung.",
  USERNAME_TAKEN: "Username itu sudah dipakai.",
  EMAIL_TAKEN: "Email itu sudah terdaftar.",
  EMAIL_SEND_FAILED: "Email tidak bisa dikirim. Silakan coba lagi nanti.",
  INVALID_VERIFICATION_TOKEN: "Tautan verifikasi ini tidak valid atau sudah kedaluwarsa.",
  INVALID_RESET_LINK: "Tautan reset ini tidak valid atau sudah kedaluwarsa.",
  EMAIL_COOLDOWN: "Tunggu {n} sebelum meminta email lagi.",
  INVALID_CREDENTIALS: "Username, email, atau kata sandi salah.",
  LYRICS_FILE_EMPTY: "File liriknya kosong.",
  LYRICS_FILE_TOO_LARGE: "File lirik tidak boleh lebih dari {n}.",
  LYRICS_FILE_TYPE: "File lirik harus berformat .lrc atau .txt.",
  LYRICS_FILE_ENCODING: "File lirik harus berupa teks UTF-8.",
  TEMP_AUDIO_EXPIRED: "Audio yang diambil sudah kedaluwarsa. Ambil lagi.",
  INVALID_SIGNATURE: "Tautan file ini sudah kedaluwarsa. Silakan coba lagi.",
  STREAM_FAILED: "File ini tidak bisa diputar. Silakan coba lagi.",
  CURRENT_PASSWORD_REQUIRED: "Masukkan kata sandi saat ini untuk membuat kata sandi baru.",
  CURRENT_PASSWORD_INCORRECT: "Kata sandi saat ini salah.",
  COVER_REQUIRED: "Pilih gambar sampul dulu.",
  PLAYLIST_COVER_NOT_FOUND: "Sampul playlist tidak ditemukan.",
  SONG_NOT_FOUND: "Lagu itu tidak ditemukan. Unggah saja filenya.",
  SPOTIFY_UNAVAILABLE: "Spotify sedang tidak bisa dibaca. Silakan coba lagi nanti.",
  CONVERSION_FAILED: "Audio ini tidak bisa dikonversi ke MP3.",
  CONVERSION_BUSY: "Terlalu banyak konversi yang berjalan. Coba lagi sebentar lagi.",
  CONVERSION_TIMED_OUT: "Konversi ke MP3 terlalu lama.",
  LINK_NOT_SUPPORTED: "Tautan itu tidak didukung. Unggah saja filenya.",
  PLAYLIST_NOT_AVAILABLE: "Playlist ini privat atau tidak ada.",
  UNSUPPORTED_M4A: "Hanya file M4A dengan audio AAC yang didukung, bukan Apple Lossless atau yang terproteksi.",
  INVALID_PLAYLIST_LINK: "Itu bukan tautan playlist.",
  PLAYLIST_EMPTY: "Playlist ini tidak punya lagu yang bisa diimpor.",
  INVALID_IMPORT_SONG: "Ada lagu yang tidak bisa diimpor. Buka lagi playlistnya lalu coba lagi.",
  TOO_MANY_SONGS: "Pilih paling banyak {n} lagu baru.",
  NO_FAILED_SONGS: "Tidak ada lagu yang gagal.",
  IMPORT_NOT_FOUND: "Impor tidak ditemukan.",
  IMPORT_ALREADY_RUNNING: "Playlist lain masih diimpor.",
  VIDEO_UNAVAILABLE: "Video itu tidak tersedia. Unggah saja filenya.",
  YOUTUBE_REFUSED: "YouTube sedang memblokir server kami. Coba lagi nanti, atau unggah filenya.",
  REGISTRATION_CLOSED:
    "Pendaftaran ditutup: Sonetopia sedang penuh. Kamu masuk daftar tunggu, dan kami akan mengirim email saat ada tempat kosong.",
}

/** Recognises the messages people meet most when the API is too old to send a code. */
const LEGACY: [RegExp, string][] = [
  [/registration is closed/i, "REGISTRATION_CLOSED"],
  [/invalid or expired reset link/i, "INVALID_RESET_LINK"],
  [/invalid or expired verification token/i, "INVALID_VERIFICATION_TOKEN"],
  [/please wait \d+ seconds/i, "EMAIL_COOLDOWN"],
  [/invalid username\/email or password/i, "INVALID_CREDENTIALS"],
  [/username already exists/i, "USERNAME_TAKEN"],
  [/email already exists/i, "EMAIL_TAKEN"],
  [/current password is incorrect/i, "CURRENT_PASSWORD_INCORRECT"],
  [/storage quota exceeded/i, "STORAGE_QUOTA_EXCEEDED"],
  [/host is not allowed/i, "URL_HOST_NOT_ALLOWED"],
  [/fetch timed out/i, "IMPORT_TIMED_OUT"],
  [/unable to fetch from the provided url/i, "IMPORT_FAILED"],
  [/youtube is refusing/i, "YOUTUBE_REFUSED"],
  [/video is not available/i, "VIDEO_UNAVAILABLE"],
  [/not found on youtube/i, "SONG_NOT_FOUND"],
  [/link is not supported/i, "LINK_NOT_SUPPORTED"],
  [/temporary audio not found/i, "TEMP_AUDIO_EXPIRED"],
]

const UNITS: Record<string, string> = { seconds: "detik", minutes: "menit", characters: "karakter", new: "" }

export function errorCode(code: string | null | undefined, message: string) {
  return code ?? LEGACY.find(([pattern]) => pattern.test(message))?.[1]
}

/** The API's error in the chosen language. */
export function serverErrorText(code: string | undefined, message: string) {
  const text = getLang() === "id" && code ? ID_ERRORS[code] : undefined
  if (!text) return message
  if (!text.includes("{n}")) return text
  const amount = /(\d+) (\w+)/.exec(message)
  // a limit we cannot read is better shown in English than left blank
  return amount ? fill(text, { n: `${amount[1]} ${UNITS[amount[2]] ?? amount[2]}`.trim() }) : message
}

/** Why a song of a playlist failed (`PlaylistImportWorker` in sonetopia-api); stored there in English. */
const IMPORT_FAILURES: Message[] = [
  "Not found on YouTube",
  "Not available on YouTube",
  "Storage is full",
  "Could not be downloaded",
]

export function importFailureText(error: string) {
  const known = IMPORT_FAILURES.find((message) => message === error)
  return known ? t(known) : error
}
