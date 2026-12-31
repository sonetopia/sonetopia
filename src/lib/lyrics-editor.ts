import { toLrc } from "@/lib/download"
import { splitStamps, type LyricLine, type Lyrics } from "@/lib/lyrics"
import { loadJSON, saveJSON } from "@/lib/persist"

/** A lyric line while it is being edited. A line without words is a break between two parts. */
export type EditorLine = { text: string; time: number | null }

/** Song details some .lrc files start with, like `[ar:Artist]`. `[Chorus]` is not one. */
const LRC_TAG = /^\[(?:ar|al|ti|au|by|la|re|ve|tool|length|offset)\s*:.*\]$/i

/** Above this many comparisons, changed rows are paired by position instead. */
const MAX_DIFF_CELLS = 4_000_000

const isTimed = (line: EditorLine): line is LyricLine => line.time !== null
const toHundredths = (seconds: number) => Math.round(Math.max(0, seconds) * 100) / 100

/** Rows nobody can see a reason for: empty ones at either end, and all but one in a row. */
function tidy(lines: EditorLine[]) {
  const isGap = (line: EditorLine | undefined) => !line || (!line.text && !isTimed(line))
  const kept = lines.filter((line, index) => !isGap(line) || !isGap(lines[index - 1]))
  while (kept.length > 0 && isGap(kept[kept.length - 1])) kept.pop()
  return kept
}

export function linesFromLyrics(lyrics: Lyrics | null): EditorLine[] {
  if (!lyrics || lyrics.kind === "instrumental") return []
  if (lyrics.kind === "synced") return lyrics.lines.map(({ text, time }) => ({ text, time }))
  return tidy(lyrics.text.split(/\r?\n/).map((text) => ({ text: text.trim(), time: null })))
}

export function textOf(lines: EditorLine[]) {
  return lines.map((line) => line.text).join("\n")
}

export function sameLines(a: EditorLine[], b: EditorLine[]) {
  return (
    a.length === b.length &&
    a.every((line, index) => line.text === b[index].text && line.time === b[index].time)
  )
}

/** Pairs of rows (old, new) whose text did not change, in order. */
function unchangedRows(before: EditorLine[], after: EditorLine[]): [number, number][] {
  const pairs: [number, number][] = []
  let start = 0
  let endA = before.length
  let endB = after.length
  while (start < endA && start < endB && before[start].text === after[start].text) {
    pairs.push([start, start])
    start += 1
  }
  const tail: [number, number][] = []
  while (endA > start && endB > start && before[endA - 1].text === after[endB - 1].text) {
    endA -= 1
    endB -= 1
    tail.unshift([endA, endB])
  }

  const rows = endA - start
  const columns = endB - start
  if (rows > 0 && columns > 0 && rows * columns <= MAX_DIFF_CELLS) {
    // longest common subsequence; common[i][j] is its length from row i and row j on
    const common = Array.from({ length: rows + 1 }, () => new Uint32Array(columns + 1))
    for (let i = rows - 1; i >= 0; i -= 1) {
      for (let j = columns - 1; j >= 0; j -= 1) {
        common[i][j] =
          before[start + i].text === after[start + j].text
            ? common[i + 1][j + 1] + 1
            : Math.max(common[i + 1][j], common[i][j + 1])
      }
    }
    let i = 0
    let j = 0
    while (i < rows && j < columns) {
      if (before[start + i].text === after[start + j].text) {
        pairs.push([start + i, start + j])
        i += 1
        j += 1
      } else if (common[i + 1][j] >= common[i][j + 1]) i += 1
      else j += 1
    }
  }
  return [...pairs, ...tail]
}

/**
 * The lines after their text was edited as a whole. Rows that stayed keep their time, and so do
 * rows that were only reworded; new rows have none. Text with `[mm:ss.xx]` stamps brings its own.
 */
export function mergeText(before: EditorLine[], text: string): EditorLine[] {
  const after: EditorLine[] = []
  let stamped = false
  for (const row of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const { times, text: words } = splitStamps(row)
    if (times.length > 0) {
      stamped = true
      for (const time of times) after.push({ text: words, time })
    } else if (!LRC_TAG.test(words)) {
      after.push({ text: words, time: null })
    }
  }

  const take = (from: number, to: number) => {
    if (after[to].time === null) after[to].time = before[from].time
  }
  let nextA = 0
  let nextB = 0
  for (const [a, b] of [...unchangedRows(before, after), [before.length, after.length]]) {
    // The rows in between changed. Words replace words in order, so splitting a line in two
    // leaves the time on the first half, and joining two keeps the time of the first one.
    const old = range(nextA, a).filter((index) => before[index].text)
    const changed = range(nextB, b).filter((index) => after[index].text)
    changed.slice(0, old.length).forEach((to, index) => take(old[index], to))
    if (a < before.length && b < after.length) take(a, b)
    nextA = a + 1
    nextB = b + 1
  }

  // a line with several stamps is sung several times, so its copies belong further down
  const merged =
    stamped && after.every((line) => isTimed(line) || !line.text)
      ? after.filter(isTimed).sort((a, b) => a.time - b.time)
      : tidy(after)
  return sameLines(before, merged) ? before : merged
}

function range(from: number, to: number) {
  return Array.from({ length: Math.max(0, to - from) }, (_, index) => from + index)
}

export function setTime(lines: EditorLine[], index: number, time: number | null): EditorLine[] {
  const next = time === null ? null : toHundredths(time)
  return lines.map((line, at) => (at === index ? { ...line, time: next } : line))
}

/** Moves every time by `seconds`. Stops when the first one reaches zero, so the spacing stays. */
export function shiftTimes(lines: EditorLine[], seconds: number): EditorLine[] {
  const first = Math.min(...lines.filter(isTimed).map((line) => line.time))
  const by = Math.max(seconds, -first)
  if (!Number.isFinite(by) || by === 0) return lines
  return lines.map((line) => (isTimed(line) ? { ...line, time: toHundredths(line.time + by) } : line))
}

/** The next line with words after `index`; breaks are only timed when someone picks them. */
export function nextLine(lines: EditorLine[], index: number): number | null {
  const next = lines.findIndex((line, at) => at > index && line.text)
  return next === -1 ? null : next
}

export function firstUntimed(lines: EditorLine[]): number | null {
  const index = lines.findIndex((line) => line.text && !isTimed(line))
  return index === -1 ? null : index
}

/** The line being sung at `position`, or -1. Unlike in the player, some may have no time yet. */
export function lineAt(lines: EditorLine[], position: number): number {
  let found = -1
  lines.forEach((line, index) => {
    if (!isTimed(line) || line.time > position) return
    if (found === -1 || line.time >= (lines[found].time ?? 0)) found = index
  })
  return found
}

/** Per line, whether it starts before one above it. */
export function startsTooEarly(lines: EditorLine[]): boolean[] {
  let latest = 0
  return lines.map(({ time }) => {
    if (time === null) return false
    const early = time < latest
    latest = Math.max(latest, time)
    return early
  })
}

export type LyricsCheck =
  | { kind: "empty" }
  /** No line has a time: saved as text that does not follow the music. */
  | { kind: "plain" }
  | { kind: "synced" }
  /** Cannot be saved: lines without a time would be lost from a synced file. */
  | { kind: "partial"; missing: number; line: number }
  /** Cannot be saved: the player sorts by time, so the lines would swap places. */
  | { kind: "order"; line: number }

export function checkLines(lines: EditorLine[]): LyricsCheck {
  if (!lines.some((line) => line.text)) return { kind: "empty" }
  if (!lines.some(isTimed)) return { kind: "plain" }
  const line = firstUntimed(lines)
  if (line !== null) {
    return { kind: "partial", line, missing: lines.filter((item) => item.text && !isTimed(item)).length }
  }
  const early = startsTooEarly(lines).indexOf(true)
  return early === -1 ? { kind: "synced" } : { kind: "order", line: early }
}

export function lyricsFile(lines: EditorLine[]): File {
  const synced = lines.some(isTimed)
  const content = synced ? toLrc(lines.filter(isTimed)) : textOf(lines)
  return new File([content], synced ? "lyrics.lrc" : "lyrics.txt", { type: "text/plain" })
}

/** `1:05.30`, precise enough to see a small move. */
export function preciseTime(seconds: number) {
  const hundredths = Math.round(seconds * 100)
  const minutes = Math.floor(hundredths / 6000)
  return `${minutes}:${((hundredths % 6000) / 100).toFixed(2).padStart(5, "0")}`
}

/** The three numbers in `1:05.30`. */
export function timeParts(time: number) {
  const all = Math.round(time * 100)
  return { minutes: Math.floor(all / 6000), seconds: Math.floor(all / 100) % 60, hundredths: all % 100 }
}

/** Reads a typed number of seconds, with a point or a comma. Null when it is not one. */
export function parseSeconds(text: string): number | null {
  const match = /^\d{0,3}([.,]\d{0,3})?$/.exec(text.trim())
  return match && /\d/.test(text) ? toHundredths(Number(text.trim().replace(",", "."))) : null
}

/* ---------- drafts: work that was not saved yet survives closing the editor ---------- */

const DRAFTS_KEY = "sonetopia:lyrics-drafts"
const DRAFTS_LIMIT = 20

type Drafts = Record<string, { lines: EditorLine[]; at: number }>

export function loadDraft(trackId: string): EditorLine[] | null {
  const lines = loadJSON<Drafts>(DRAFTS_KEY, {})[trackId]?.lines
  return Array.isArray(lines) ? lines : null
}

/** Null removes the draft. */
export function saveDraft(trackId: string, lines: EditorLine[] | null) {
  const drafts = loadJSON<Drafts>(DRAFTS_KEY, {})
  if (!lines && !drafts[trackId]) return
  delete drafts[trackId]
  if (lines) drafts[trackId] = { lines, at: Date.now() }
  const newest = Object.entries(drafts).sort(([, a], [, b]) => b.at - a.at)
  saveJSON(DRAFTS_KEY, Object.fromEntries(newest.slice(0, DRAFTS_LIMIT)))
}
