import { t } from "@/lib/i18n"
import { useEffect, useRef, useState } from "react"
import { getAudioLyricsFile } from "@/api/audio"
import type { Track } from "@/lib/library"

const LRCLIB_API = "https://lrclib.net/api"
/** lrclib matches on duration; anything further off is a different recording or edit. */
const DURATION_TOLERANCE_S = 3

export type LyricLine = { time: number; text: string }

export type Lyrics =
  | { kind: "synced"; lines: LyricLine[]; plain: string | null }
  | { kind: "plain"; text: string }
  | { kind: "instrumental" }

export type LrclibRecord = {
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

/** One row of LRC text as its times (none for plain text) and its words. */
export function splitStamps(row: string): { times: number[]; text: string } {
  const times = [...row.matchAll(LRC_TIME)].map(
    ([, minutes, seconds]) => Number(minutes) * 60 + Number(seconds.replace(":", "."))
  )
  return { times, text: row.replace(LRC_TIME, "").trim() }
}

/** Parses LRC text into time-sorted lines; a line with several stamps appears once per stamp. */
export function parseLrc(source: string): LyricLine[] {
  const lines: LyricLine[] = []
  for (const row of source.split(/\r?\n/)) {
    const { times, text } = splitStamps(row)
    for (const time of times) lines.push({ time, text })
  }
  return lines.sort((a, b) => a.time - b.time)
}

/**
 * Lyrics from the user's own file: synced when it carries timestamps, otherwise plain.
 * Returns null for a file with no usable text.
 */
export function lyricsFromText(source: string): Lyrics | null {
  const text = source.replace(/^\uFEFF/, "")
  const lines = parseLrc(text)
  if (lines.length > 0) {
    return { kind: "synced", lines, plain: lines.map((line) => line.text).join("\n") }
  }
  const trimmed = text.trim()
  return trimmed ? { kind: "plain", text: trimmed } : null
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

export function toLyrics(record: LrclibRecord): Lyrics | null {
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

/** Sent so LRCLIB can tell this app apart (it raises the anonymous rate limit). */
const LRCLIB_CLIENT = import.meta.env.VITE_LRCLIB_CLIENT || "Sonetopia (web)"
const DEFAULT_RETRY_AFTER_S = { 429: 30, 503: 1 } as const

/** LRCLIB asked us to slow down; nothing is sent to it before `retryAt`. */
export class LyricsRateLimitedError extends Error {
  readonly retryAt: number
  constructor(retryAt: number) {
    super(t("LRCLIB is busy right now"))
    this.name = "LyricsRateLimitedError"
    this.retryAt = retryAt
  }
}

let blockedUntil = 0

/**
 * Every LRCLIB call goes through here: it identifies the client and honours `Retry-After`
 * (with jitter, as LRCLIB asks), globally, so a busy moment does not turn into a ban.
 * Returns null for 404.
 */
async function lrclib<T>(path: string): Promise<T | null> {
  if (Date.now() < blockedUntil) throw new LyricsRateLimitedError(blockedUntil)

  const response = await fetch(`${LRCLIB_API}${path}`, { headers: { "Lrclib-Client": LRCLIB_CLIENT } })
  if (response.status === 429 || response.status === 503) {
    const header = Number(response.headers.get("Retry-After"))
    const seconds = Number.isFinite(header) && header > 0 ? header : DEFAULT_RETRY_AFTER_S[response.status]
    blockedUntil = Date.now() + seconds * 1000 * (1 + Math.random() * 0.3)
    throw new LyricsRateLimitedError(blockedUntil)
  }
  if (response.status === 404) return null
  // under heavy load the network edge may answer with an HTML page
  if (!response.ok || !response.headers.get("Content-Type")?.includes("json")) {
    throw new Error(t("Lyrics lookup failed ({status})", { status: response.status }))
  }
  return (await response.json()) as T
}

async function search(params: Record<string, string>) {
  return (await lrclib<LrclibRecord[]>(`/search?${new URLSearchParams(params)}`)) ?? []
}

/* ---------- persistent record cache (survives reloads; keyed by LRCLIB id) ---------- */

const RECORD_CACHE_KEY = "sonetopia:lyrics"
const RECORD_CACHE_LIMIT = 150

type RecordCache = Record<string, { record: LrclibRecord; at: number }>

function readRecordCache(): RecordCache {
  try {
    return JSON.parse(localStorage.getItem(RECORD_CACHE_KEY) ?? "{}") as RecordCache
  } catch {
    return {}
  }
}

function cachedRecord(id: number): LrclibRecord | null {
  return readRecordCache()[id]?.record ?? null
}

function rememberRecord(record: LrclibRecord) {
  try {
    const cache = readRecordCache()
    cache[record.id] = { record, at: Date.now() }
    const entries = Object.entries(cache)
    if (entries.length > RECORD_CACHE_LIMIT) {
      entries.sort(([, a], [, b]) => b.at - a.at)
      localStorage.setItem(RECORD_CACHE_KEY, JSON.stringify(Object.fromEntries(entries.slice(0, RECORD_CACHE_LIMIT))))
      return
    }
    localStorage.setItem(RECORD_CACHE_KEY, JSON.stringify(cache))
  } catch {
    // storage full or disabled: lyrics still work, just without the reload cache
  }
}

async function recordById(id: number): Promise<LrclibRecord | null> {
  const cached = cachedRecord(id)
  if (cached) return cached
  const record = await lrclib<LrclibRecord>(`/get/${id}`)
  if (record) rememberRecord(record)
  return record
}

/** Automatic match from the track's title, artist and duration (up to three searches). */
async function findMatch(track: Track): Promise<LrclibRecord | null> {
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
    if (match) {
      rememberRecord(match)
      return match
    }
  }
  return null
}

/** Free-text search for the "Choose lyrics" dialog (LRCLIB returns at most 20). */
export async function searchLyrics(query: string): Promise<LrclibRecord[]> {
  const q = query.trim()
  if (!q) return []
  const records = await search({ q })
  return records.filter((record) => record.instrumental || toLyrics(record) !== null)
}

/** The record the user picked, cached so the panel can show it straight away. */
export function rememberLyricsRecord(record: LrclibRecord) {
  rememberRecord(record)
}

export type ResolvedLyrics = {
  lyrics: Lyrics | null
  /** LRCLIB id the lyrics came from (null when none). */
  recordId: number | null
  /** A new automatic match worth storing on the track. */
  matched: boolean
}

async function resolve(track: Track): Promise<ResolvedLyrics> {
  // The user's own file wins over everything else and is never replaced by an automatic match.
  if (track.hasLyricsFile) {
    const file = await getAudioLyricsFile(track.id)
    return { lyrics: lyricsFromText(file.content), recordId: null, matched: false }
  }
  // the user said this track has no lyrics
  if (track.lyricsPinned && track.lrclibId == null) {
    return { lyrics: null, recordId: null, matched: false }
  }
  if (track.lrclibId != null) {
    const record = await recordById(track.lrclibId)
    if (record) return { lyrics: toLyrics(record), recordId: record.id, matched: false }
    // the stored record is gone; a pinned choice stays as is, an automatic one is re-matched
    if (track.lyricsPinned) return { lyrics: null, recordId: null, matched: false }
  }
  const match = await findMatch(track)
  return {
    lyrics: match ? toLyrics(match) : null,
    recordId: match?.id ?? null,
    matched: match !== null && match.id !== track.lrclibId,
  }
}

const lyricsKey = (track: Track) =>
  `${track.id}:${track.title}:${track.artist}:${track.lrclibId ?? ""}:${track.lyricsPinned ? 1 : 0}:${track.hasLyricsFile ? `f${track.lyricsFileVersion ?? 0}` : ""}`

// Per session: the same track is resolved once, misses included.
const cache = new Map<string, Promise<ResolvedLyrics>>()
// Automatic matches already handed to `onMatch`, so each is stored once.
const reportedMatches = new Set<string>()

export function getLyrics(track: Track): Promise<ResolvedLyrics> {
  const key = lyricsKey(track)
  const cached = cache.get(key)
  if (cached) return cached
  const request = resolve(track)
  cache.set(key, request)
  // a failed lookup can be retried next time
  request.catch(() => cache.delete(key))
  return request
}

export type LyricsState =
  | { status: "idle" | "loading" }
  | { status: "ready"; lyrics: Lyrics | null; recordId: number | null }
  | { status: "error"; retryAt: number | null }

/**
 * Lyrics for `track`, fetched only while `enabled` (e.g. the lyrics panel is visible).
 * `onMatch` receives a new automatic match so it can be stored with the track.
 */
export function useLyrics(
  track: Track | undefined,
  enabled: boolean,
  onMatch?: (track: Track, recordId: number) => void
) {
  const [state, setState] = useState<{ key: string; value: LyricsState }>({
    key: "",
    value: { status: "idle" },
  })
  const [attempt, setAttempt] = useState(0)
  const key = track ? `${lyricsKey(track)}:${attempt}` : ""
  const onMatchRef = useRef(onMatch)
  useEffect(() => {
    onMatchRef.current = onMatch
  }, [onMatch])

  useEffect(() => {
    if (!enabled || !track) return
    // Requests are small and cached, so a stale one is left to finish and simply ignored.
    let stale = false
    getLyrics(track).then(
      (resolved) => {
        const matchKey = `${track.id}:${resolved.recordId}`
        if (resolved.matched && resolved.recordId !== null && !reportedMatches.has(matchKey)) {
          reportedMatches.add(matchKey)
          onMatchRef.current?.(track, resolved.recordId)
        }
        if (!stale) {
          setState({
            key,
            value: { status: "ready", lyrics: resolved.lyrics, recordId: resolved.recordId },
          })
        }
      },
      (cause: unknown) => {
        const retryAt = cause instanceof LyricsRateLimitedError ? cause.retryAt : null
        if (!stale) setState({ key, value: { status: "error", retryAt } })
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
