import type { PlaylistSong } from "@/api/playlist-imports"

/** Same rule as the API: a song opened from a playlist (`watch?v=…&list=…`) is a song. */
export function isPlaylistLink(value: string) {
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    return false
  }
  if (url.hostname === "open.spotify.com") {
    return /^(\/intl-[a-z-]+)?\/(playlist|album)\/[A-Za-z0-9]{22}\/?$/.test(url.pathname)
  }
  return (
    /(^|\.)youtube\.com$/.test(url.hostname) &&
    url.pathname === "/playlist" &&
    url.searchParams.has("list")
  )
}

/** `room` is null for accounts without a quota. */
export type ImportLimits = { room: number | null; maxSongs: number }

/** The songs, by index, that fit: from the top, and a long one is skipped rather than ending the list. */
export function songsThatFit(songs: PlaylistSong[], { room, maxSongs }: ImportLimits) {
  const picked = new Set<number>()
  let bytes = 0
  let added = 0
  songs.forEach((song, index) => {
    if (!song.inLibrary) {
      if (added === maxSongs || (room !== null && bytes + song.estimatedBytes > room)) return
      bytes += song.estimatedBytes
      added += 1
    }
    picked.add(index)
  })
  return picked
}

export function selectionTotals(songs: PlaylistSong[], picked: ReadonlySet<number>, limits: ImportLimits) {
  let bytes = 0
  let added = 0
  for (const index of picked) {
    if (songs[index].inLibrary) continue
    bytes += songs[index].estimatedBytes
    added += 1
  }
  return {
    bytes,
    tooLarge: limits.room !== null && bytes > limits.room,
    tooMany: added > limits.maxSongs,
  }
}
