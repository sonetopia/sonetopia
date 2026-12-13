import { useEffect, useState } from "react"
import type { Track } from "@/lib/library"

const LRCLIB_API = "https://lrclib.net/api"
/** lrclib matches on duration; anything further off is a different recording or edit. */
const DURATION_TOLERANCE_S = 3

export type LyricLine = { time: number; text: string }

export type Lyrics =
  | { kind: "synced"; lines: LyricLine[]; plain: string | null }
  | { kind: "plain"; text: string }
  | { kind: "instrumental" }

type LrclibRecord = {
  id: number
  trackName: string
  artistName: string
  albumName: string | null
  duration: number
  instrumental: boolean
  plainLyrics: string | null
  syncedLyrics: string | null
}

const LRC_TIME = /\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g

/** Parses LRC text into time-sorted lines; a line with several stamps appears once per stamp. */
export function parseLrc(source: string): LyricLine[] {
  const lines: LyricLine[] = []
  for (const raw of source.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(LRC_TIME)]
    if (stamps.length === 0) continue
    const text = raw.replace(LRC_TIME, "").trim()
    for (const [, minutes, seconds] of stamps) {
      lines.push({ time: Number(minutes) * 60 + Number(seconds.replace(":", ".")), text })
    }
  }
  return lines.sort((a, b) => a.time - b.time)
}

/** Index of the line being sung at `position`, or -1 before the first one. */
export function activeLineIndex(lines: LyricLine[], position: number): number {
  let low = 0
  let high = lines.length - 1
  let found = -1
  while (low <= high) {
    const mid = (low + high) >> 1
    if (lines[mid].time <= position) {
      found = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  return found
}

/**
 * Imported audio carries video-site metadata: "(Official Video)", "[Lyrics]", "Artist - Topic",
 * "ArtistVEVO". Strip that noise so lrclib can match the song.
 */
export function cleanTitle(title: string): string {
  return title
    .replace(/[([](?:official|lyrics?|audio|video|visuali[sz]er|mv|hd|hq|4k|remaster(?:ed)?)[^)\]]*[)\]]/gi, "")
    .replace(/\s+[|•].*$/, "")
    .replace(/\s{2,}/g, " ")
    .trim()
}

export function cleanArtist(artist: string): string {
  return artist
    .replace(/\s*-\s*topic$/i, "")
    .replace(/vevo$/i, "")
    .replace(/\s+official$/i, "")
    .trim()
}

/** "Artist - Title" uploads often have the uploader as artist; split the title instead. */
export function lookupTerms(track: Pick<Track, "title" | "artist">) {
  const title = cleanTitle(track.title)
  const artist = cleanArtist(track.artist)
  const dash = title.match(/^(.+?)\s+[-–—]\s+(.+)$/)
  if (dash) return { title: dash[2].trim(), artist: dash[1].trim(), fallbackArtist: artist }
  return { title, artist, fallbackArtist: null }
}

function toLyrics(record: LrclibRecord): Lyrics | null {
  if (record.instrumental) return { kind: "instrumental" }
  if (record.syncedLyrics?.trim()) {
    const lines = parseLrc(record.syncedLyrics)
    if (lines.length > 0) return { kind: "synced", lines, plain: record.plainLyrics }
  }
  if (record.plainLyrics?.trim()) return { kind: "plain", text: record.plainLyrics.trim() }
  return null
}

function closest(records: LrclibRecord[], duration: number): LrclibRecord | undefined {
  const usable = records.filter((record) => toLyrics(record) !== null)
  if (!(duration > 0)) return usable.find((record) => record.syncedLyrics) ?? usable[0]
  return usable
    .filter((record) => Math.abs(record.duration - duration) <= DURATION_TOLERANCE_S)
    .sort((a, b) => {
      // synced beats plain, then the closest duration wins
      const synced = Number(Boolean(b.syncedLyrics)) - Number(Boolean(a.syncedLyrics))
      return synced || Math.abs(a.duration - duration) - Math.abs(b.duration - duration)
    })[0]
}

async function search(params: Record<string, string>) {
  const response = await fetch(`${LRCLIB_API}/search?${new URLSearchParams(params)}`)
  if (!response.ok) throw new Error(`Lyrics lookup failed (${response.status})`)
  return (await response.json()) as LrclibRecord[]
}

// Per session: the same track is looked up once, misses included.
const cache = new Map<string, Promise<Lyrics | null>>()

async function lookup(track: Track): Promise<Lyrics | null> {
  const { title, artist, fallbackArtist } = lookupTerms(track)
  if (!title) return null

  const attempts: Record<string, string>[] = []
  if (artist) attempts.push({ track_name: title, artist_name: artist })
  if (fallbackArtist && fallbackArtist !== artist) {
    attempts.push({ track_name: title, artist_name: fallbackArtist })
  }
  attempts.push({ q: [artist, title].filter(Boolean).join(" ") })

  for (const params of attempts) {
    const match = closest(await search(params), track.duration)
    if (match) return toLyrics(match)
  }
  return null
}

export function getLyrics(track: Track): Promise<Lyrics | null> {
  const key = `${track.id}:${track.title}:${track.artist}`
  const cached = cache.get(key)
  if (cached) return cached
  const request = lookup(track)
  cache.set(key, request)
  // a failed lookup can be retried next time
  request.catch(() => cache.delete(key))
  return request
}

export type LyricsState =
  | { status: "idle" | "loading" }
  | { status: "ready"; lyrics: Lyrics | null }
  | { status: "error" }

/** Lyrics for `track`, fetched only while `enabled` (e.g. the lyrics panel is visible). */
export function useLyrics(track: Track | undefined, enabled: boolean) {
  const [state, setState] = useState<{ key: string; value: LyricsState }>({
    key: "",
    value: { status: "idle" },
  })
  const [attempt, setAttempt] = useState(0)
  const key = track ? `${track.id}:${track.title}:${track.artist}:${attempt}` : ""

  useEffect(() => {
    if (!enabled || !track) return
    // Requests are small and cached, so a stale one is left to finish and simply ignored.
    let stale = false
    getLyrics(track).then(
      (lyrics) => {
        if (!stale) setState({ key, value: { status: "ready", lyrics } })
      },
      () => {
        if (!stale) setState({ key, value: { status: "error" } })
      }
    )
    return () => {
      stale = true
    }
  }, [enabled, track, key])

  const value: LyricsState =
    !enabled || !track ? { status: "idle" } : state.key === key ? state.value : { status: "loading" }
  return { state: value, retry: () => setAttempt((count) => count + 1) }
}
