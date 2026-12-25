import {
  buildCodeDocument,
  hashText,
  toCodeFilename,
  type CodeRow,
  type CodeTokenKind,
} from "@/lib/animated-lyrics"
import type { LyricLine } from "@/lib/lyrics"

/**
 * The song as a code file that is filmed: where every letter sits, when it appears, and where the
 * camera is. Everything is a function of the time in the song, so seeking, pausing and exporting a
 * video all give the same picture.
 *
 * Lengths are in ems: x is counted from the left edge of the code, y downwards from the first row.
 */

export const CHAR_WIDTH = 0.6
export const ROW_HEIGHT = 1.55
/** An em at its largest, as a part of the picture's shorter side. */
export const LARGEST_LETTER = 0.15

export type Glyph = {
  ch: string
  kind: CodeTokenKind
  col: number
  /** Part of a sung word, not of the code around it. */
  sung: boolean
  /** Seconds into the song at which it appears. */
  at: number
}

/** A row on screen; a long statement is broken over several. */
export type SceneLine = {
  /** Line number in the file; null for the continuation of a long statement. */
  number: number | null
  glyphs: Glyph[]
}

/** A word of a statement: when it appears, and where the caret is once it has. */
export type Stop = { at: number; x: number }

/** How the camera looks at a statement, in degrees. */
export type Shot = { yaw: number; pitch: number; roll: number; zoom: number }

/** One moment the camera stops at. */
export type Beat = {
  kind: "intro" | "line" | "pause" | "outro"
  /** When it starts. The camera sets off `lead` earlier and has arrived `tail` later. */
  at: number
  lead: number
  tail: number
  /** Between these the words appear. */
  typedFrom: number
  typedTo: number
  stops: Stop[]
  left: number
  right: number
  top: number
  bottom: number
  shot: Shot
  /** The word that hangs behind the code. */
  ghost: string
}

export type Scene = {
  lines: SceneLine[]
  beats: Beat[]
  /** Rows the terminal takes, below the file. */
  terminal: SceneLine[]
  /** Row the terminal starts at. */
  terminalTop: number
  /** Seconds into the song at which the film is over; for a clip that can be after its music. */
  end: number
}

/** The part of a song a video is made of: up to and including line `last`, until `end` seconds. */
export type Clip = { last: number; end: number }

const LETTER = /[\p{L}\p{N}\p{M}]/u
/** Drawn twice as wide as a Latin letter, and written without spaces. */
const WIDE = /[\u1100-\u115f\u2e80-\u303e\u3041-\u33ff\u3400-\u4dbf\u4e00-\u9fff\ua000-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/
export const columnsOf = (ch: string) => (WIDE.test(ch) ? 2 : 1)

/** Words of the language itself; they arrive with the sung word after them. */
const LANGUAGE: ReadonlySet<CodeTokenKind> = new Set(["keyword", "control", "operator", "punct"])

/** Poses the camera picks from. None is steep enough to make the words hard to read. */
const SHOTS: readonly Shot[] = [
  { yaw: -24, pitch: 10, roll: -3, zoom: 1 },
  { yaw: 20, pitch: 14, roll: 2.5, zoom: 0.96 },
  { yaw: -10, pitch: 26, roll: 1.5, zoom: 1.02 },
  { yaw: 27, pitch: -6, roll: 4, zoom: 0.94 },
  { yaw: 9, pitch: -17, roll: -5, zoom: 1.04 },
  { yaw: -19, pitch: -9, roll: 4.5, zoom: 0.98 },
]
const INTRO_SHOT: Shot = { yaw: -16, pitch: 22, roll: -2, zoom: 0.9 }
const OUTRO_SHOT: Shot = { yaw: 7, pitch: 8, roll: -1, zoom: 0.92 }

const OVERVIEW_SHOT: Shot = { yaw: 14, pitch: 24, roll: 2, zoom: 1.1 }

const LEAD_SECONDS = 0.38
const TAIL_SECONDS = 0.5
/** Longest time one word is given, so a line before a long silence is not typed in slow motion. */
const SECONDS_PER_WORD = 0.52
const TERMINAL_GAP_ROWS = 9
/** Seconds of music after the last word that are too many to spend on one shot. */
const LONG_ENDING = 16
/** What the terminal takes at its own pace, from the moment the camera leaves for it. */
export const ENDING_SECONDS = 4
/** With less than this left it would only be a flash, so the camera stays at the last words. */
const SHORTEST_ENDING = 1.5
/** How long the camera stays at the last words at most, once they are written. */
const LINGER_SECONDS = 1.2
/** A clip can wait for a long last note, which would otherwise fade out with the music. */
const CLIP_LINGER_SECONDS = 3

/** Too narrow for a whole statement: it stays on one line and the camera moves along with it. */
const isNarrow = ({ width, height }: { width: number; height: number }) => width < height

/** Columns a statement may take before it is broken, by the shape of the picture. */
export function columnsFor(width: number, height: number) {
  return isNarrow({ width, height }) ? Infinity : Math.round(Math.min(44, (width / height) * 27))
}
/** Columns across a narrow picture. */
const NARROW_COLUMNS = 20
/** The terminal stands still, so there everything has to fit. */
const NARROW_TERMINAL_COLUMNS = 30

type Letter = Omit<Glyph, "col" | "at"> & { group: number; breakBefore: boolean }

/** The letters of a row, grouped into words: `thatYou` is two, and brackets go with their word. */
function lettersOf(row: CodeRow): { letters: Letter[]; weights: number[] } {
  const letters: Letter[] = []
  const weights: number[] = []
  let previous = ""
  row.tokens.forEach((token, index) => {
    for (const [position, ch] of Array.from(token.text).entries()) {
      const isLetter = LETTER.test(ch)
      const starts =
        isLetter &&
        (position === 0 ||
          !LETTER.test(previous) ||
          WIDE.test(ch) ||
          (/\p{Lu}/u.test(ch) && /\p{Ll}/u.test(previous)))
      if (starts || weights.length === 0) weights.push(LANGUAGE.has(token.kind) ? 0.3 : 1)
      else if (isLetter) weights[weights.length - 1] += 0.1
      letters.push({
        ch,
        kind: token.kind,
        sung: isLetter && !LANGUAGE.has(token.kind),
        group: weights.length - 1,
        // like a formatter would: before a chained call, or after a space
        breakBefore: (ch === "." && token.kind === "punct" && index > 0) || previous === " ",
      })
      previous = ch
    }
  })
  return { letters, weights }
}

/** Times at which the words of a statement appear, spread between `from` and `to`. */
function wordTimes(weights: number[], from: number, to: number) {
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1
  let done = 0
  return weights.map((weight) => {
    const at = from + ((to - from) * done) / total
    done += weight
    return at
  })
}

/** Lays a row out over as many lines as it needs, and notes in `stops` where its words end. */
function layOut(
  row: CodeRow,
  number: number,
  columns: number,
  from: number,
  to: number,
  stops: Stop[] = []
): SceneLine[] {
  const { letters, weights } = lettersOf(row)
  const times = wordTimes(weights, from, to)
  const lines: SceneLine[] = []
  const hanging = (row.indent + 1) * 2
  let start = 0
  while (start < letters.length || lines.length === 0) {
    const first = lines.length === 0
    let col = first ? row.indent * 2 : hanging
    let end = start
    let breakAt = -1
    let wordAt = -1
    while (end < letters.length) {
      const width = columnsOf(letters[end].ch)
      if (end > start && letters[end].breakBefore) breakAt = end
      if (end > start && letters[end].group !== letters[end - 1].group) wordAt = end
      if (col + width > columns && end > start) break
      col += width
      end += 1
    }
    // failing a tidy place, at least not inside a word
    if (end < letters.length && breakAt > start) end = breakAt
    else if (end < letters.length && wordAt > start) end = wordAt
    let at = first ? row.indent * 2 : hanging
    let inGroup = 0
    const glyphs: Glyph[] = []
    for (let index = start; index < end; index += 1) {
      const { ch, kind, sung, group } = letters[index]
      inGroup = index > start && letters[index - 1].group === group ? inGroup + 1 : 0
      glyphs.push({ ch, kind, sung, col: at, at: times[group] + Math.min(0.14, inGroup * 0.02) })
      at += columnsOf(ch)
      if (stops.length <= group) stops.push({ at: times[group], x: 0 })
      stops[group].x = at * CHAR_WIDTH
    }
    lines.push({ number: first ? number : null, glyphs })
    if (end === start) break
    start = end
    while (letters[start]?.ch === " ") start += 1
  }
  return lines
}

function boundsOf(lines: SceneLine[], top: number) {
  const ends = lines.map((line) => {
    const last = line.glyphs[line.glyphs.length - 1]
    return last ? last.col + columnsOf(last.ch) : 0
  })
  const starts = lines.map((line) => line.glyphs[0]?.col ?? 0)
  return {
    left: Math.min(...starts) * CHAR_WIDTH,
    right: Math.max(...ends) * CHAR_WIDTH,
    top: top * ROW_HEIGHT,
    bottom: (top + lines.length) * ROW_HEIGHT,
  }
}

/** The longest word says most about a line; short ones like "you" do not fill the background. */
function ghostOf(text: string) {
  const words = text.match(/[\p{L}\p{M}]+(?:['’]\p{L}+)?/gu) ?? []
  const longest = words.reduce((best, word) => (word.length > best.length ? word : best), "")
  if (WIDE.test(longest)) return longest.slice(0, 4)
  return longest.length >= 4 ? longest.slice(0, 16).toUpperCase() : ""
}

/** The same lyric is always filmed the same way, but never twice in a row from the same side. */
function shotFor(text: string, previous: Shot): Shot {
  const index = hashText(text.trim().toLowerCase()) % SHOTS.length
  const shot = SHOTS[index]
  return shot === previous ? SHOTS[(index + 1) % SHOTS.length] : shot
}

/** The name of the file, cut after a whole word so that the command fits on one line. */
function shortFilename(title: string, room: number) {
  const name = toCodeFilename(title)
  if (name.length <= room) return name
  const words = name.replace(/\.js$/, "").split("-")
  while (words.length > 1 && words.join("-").length + 3 > room) words.pop()
  return `${words.join("-").slice(0, Math.max(1, room - 3))}.js`
}

function terminalRows(
  { title, artist, duration }: { title: string; artist: string; duration: number },
  sung: number,
  columns: number
): CodeRow[] {
  const row = (kind: CodeTokenKind, text: string, indent = 0): CodeRow => ({
    kind: "scaffold",
    lyricIndex: -1,
    indent,
    section: null,
    tokens: [{ kind, text }],
  })
  const minutes = Math.floor(duration / 60)
  const length = `${minutes}m ${String(Math.floor(duration % 60)).padStart(2, "0")}s`
  const command = row("punct", "$ ")
  command.tokens.push({ kind: "ident", text: `node ${shortFilename(title, columns - 7)}` })
  const done = row("string", "✓ ")
  done.tokens.push({
    kind: "comment",
    text: `${sung} ${sung === 1 ? "line" : "lines"}${duration > 0 ? ` in ${length}` : ""}`,
  })
  return [command, row("fn", title, 1), ...(artist ? [row("ident", artist, 1)] : []), done]
}

/** A clip is a song that stops after its last line: what is sung next is not in the file. */
function cutAfter(lyrics: LyricLine[], last: number): LyricLine[] {
  const next = lyrics[last + 1]
  return [...lyrics.slice(0, last + 1), ...(next ? [{ ...next, text: "" }] : [])]
}

/**
 * Lays out the whole film. A clip always ends in the terminal, if need be after its music; a song
 * that is played cannot wait for that, so there the terminal hurries, or is left out.
 */
export function buildScene(
  song: LyricLine[],
  meta: { title: string; artist: string; duration: number },
  columns: number,
  clip?: Clip
): Scene {
  const lyrics = clip ? cutAfter(song, clip.last) : song
  const musicEnd = clip?.end ?? meta.duration
  const linger = clip ? CLIP_LINGER_SECONDS : LINGER_SECONDS
  const rows = buildCodeDocument(lyrics, { ...meta, duration: musicEnd })
  const firstTime = lyrics[0]?.time ?? 0
  const lines: SceneLine[] = []
  const beats: Beat[] = []

  // The heading is the title card: it is written while the song has not started singing yet.
  const headingLength = meta.title.length + meta.artist.length
  const headingTo = Math.min(Math.max(2.2, headingLength * 0.08), firstTime * 0.6)
  /** Rows between two lyrics, such as `}` and the next function, wait for the lyric after them. */
  let waiting: CodeRow[] = []
  const place = (row: CodeRow, from: number, to: number) => {
    const top = lines.length
    const stops: Stop[] = []
    lines.push(...layOut(row, rows.indexOf(row) + 1, columns, from, to, stops))
    return { ...boundsOf(lines.slice(top), top), stops }
  }
  const flush = (at: number) => {
    waiting.forEach((row) => place(row, at, at + 0.12))
    waiting = []
  }

  let lastTyped = 0
  let wordsEnd = rows.some((row) => row.kind === "lyric") ? 0 : musicEnd
  rows.forEach((row) => {
    if (row.kind === "scaffold") {
      const isHeading = beats.length === 0 && row.tokens[0]?.kind === "comment"
      if (!isHeading) {
        waiting.push(row)
        return
      }
      flush(-1)
      const bounds = place(row, 0.15, headingTo)
      beats.push({
        kind: "intro",
        at: -Infinity,
        lead: 0,
        tail: 0,
        typedFrom: 0.15,
        typedTo: headingTo,
        ...bounds,
        shot: INTRO_SHOT,
        ghost: "",
      })
      return
    }

    const { time, text } = lyrics[row.lyricIndex]
    const next = lyrics[row.lyricIndex + 1]?.time ?? Math.max(time + 4, musicEnd)
    const length = Math.max(0, next - time)
    const words = text.split(/\s+/).filter(Boolean).length
    const typed = Math.min(length * 0.78, 0.3 + Math.max(1, words) * SECONDS_PER_WORD)
    flush(time - Math.min(0.3, length * 0.2))
    const bounds = place(row, time, time + typed)
    const sung = text.trim() !== ""
    const previous = beats[beats.length - 1]?.shot ?? INTRO_SHOT
    beats.push({
      kind: sung ? "line" : "pause",
      at: time,
      lead: 0,
      tail: 0,
      typedFrom: time,
      typedTo: time + typed,
      ...bounds,
      shot: sung ? shotFor(text, previous) : { ...INTRO_SHOT, yaw: -INTRO_SHOT.yaw, zoom: 0.62 },
      ghost: ghostOf(text),
    })
    lastTyped = time + typed
    // with no line after it, where it stops is a guess, so then the ending gets its time first
    const least = row.lyricIndex + 1 < lyrics.length ? linger : sung ? 0.4 : 0
    const spare = musicEnd - lastTyped - ENDING_SECONDS
    wordsEnd = Math.min(next, lastTyped + Math.min(linger, Math.max(least, spare)))
  })
  flush(lastTyped + 0.4)

  // The song ends in a terminal that has run the file. When the music goes on for long after the
  // last word, the camera first steps back to look at what has been written.
  const hasEnding = clip !== undefined || lyrics.length > 0
  const canWait = clip !== undefined || musicEnd <= 0
  const end = canWait ? Math.max(musicEnd, wordsEnd + ENDING_SECONDS) : musicEnd
  const pace = Math.min(1, (end - wordsEnd) / ENDING_SECONDS)
  const isLong = beats.length > 1 && end - lastTyped > LONG_ENDING
  const outroAt = isLong ? end - 10 : wordsEnd + LEAD_SECONDS * pace
  if (isLong) {
    const top = Math.max(0, lines.length - 9)
    beats.push({
      kind: "pause",
      at: lastTyped + 1.8,
      lead: 0,
      tail: 0,
      typedFrom: lastTyped + 1.8,
      typedTo: lastTyped + 2.8,
      stops: [],
      ...boundsOf(lines.slice(top), top),
      shot: OVERVIEW_SHOT,
      ghost: "",
    })
  }
  const terminalTop = lines.length + TERMINAL_GAP_ROWS
  const terminal: SceneLine[] = []
  const sungLines = song.filter((line) => line.text.trim()).length
  if (hasEnding && pace >= SHORTEST_ENDING / ENDING_SECONDS) {
    let at = outroAt + 0.35 * pace
    const across = Math.min(columns, Number.isFinite(columns) ? columns : NARROW_TERMINAL_COLUMNS)
    const rowsShown = terminalRows(meta, sungLines, across)
    rowsShown.forEach((row, index) => {
      const typing = (index === 0 ? 0.9 : 0.15) * pace
      // it is not done before the song is
      if (index === rowsShown.length - 1) at = Math.max(at, end - 2.4)
      terminal.push(...layOut(row, index + 1, across, at, at + typing))
      at += typing + (index === 0 ? 0.45 : 0.18) * pace
    })
    const text = boundsOf(terminal, terminalTop)
    beats.push({
      kind: "outro",
      at: outroAt,
      lead: 0,
      tail: 0,
      typedFrom: outroAt + 0.35 * pace,
      typedTo: at,
      stops: [],
      // the window around the text
      left: -1.4,
      right: Math.max(text.right, across * CHAR_WIDTH * 0.7) + 1.6,
      top: text.top - 2.6,
      bottom: text.bottom + 1.6,
      shot: OUTRO_SHOT,
      ghost: "",
    })
  }

  // The camera has always arrived before it leaves again, however fast the lines follow.
  beats.forEach((beat, index) => {
    const before = beats[index - 1]
    if (!before) return
    const sinceBefore = beat.at - Math.max(0, before.at)
    const untilNext = (beats[index + 1]?.at ?? Infinity) - beat.at
    const [lead, tail] = beat.kind === "outro" ? [LEAD_SECONDS * pace, 1.1 * pace] : [LEAD_SECONDS, TAIL_SECONDS]
    beat.lead = Math.min(lead, Math.max(0, sinceBefore) * 0.4)
    beat.tail = Math.min(tail, Math.max(0, untilNext) * 0.4)
  })
  return { lines, beats, terminal, terminalTop, end }
}

export type Camera = {
  /** The point it looks at. */
  x: number
  y: number
  /** Pixels per em at that point. */
  scale: number
  /** Radians. */
  yaw: number
  pitch: number
  roll: number
  /** Where the light of the caret is. */
  lampX: number
  lampY: number
  /** Half the height of what is in focus, around `y`. */
  focus: number
  /** The beat it is at, or on its way to, and how far on its way it is (0..1). */
  beat: number
  arrival: number
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
const RADIANS = Math.PI / 180

/** A hand holding the camera: slow, small, and never quite repeating. */
const sway = (time: number, seed: number) =>
  Math.sin(time * 0.61 + seed) * 0.6 + Math.sin(time * 1.07 + seed * 2.3) * 0.4

/**
 * Where the caret is, without its jumps from word to word: always on its way to the end of the next
 * one, so that a camera that follows it is there in time.
 */
function caretAt(stops: Stop[], time: number) {
  const exact = (t: number) => {
    const next = stops.findIndex((stop) => stop.at > t)
    if (next === 0) return stops[0].x
    if (next < 0) return stops[stops.length - 1].x
    const [a, b] = [stops[next - 1], stops[next]]
    return mix(a.x, b.x, (t - a.at) / (b.at - a.at))
  }
  let sum = 0
  for (let step = -3; step <= 3; step += 1) sum += exact(time + step * 0.1)
  return sum / 7
}

function poseAt(beat: Beat, view: { width: number; height: number }, time: number, calm: boolean) {
  const width = Math.max(1, beat.right - beat.left)
  const height = Math.max(ROW_HEIGHT, beat.bottom - beat.top)
  const largest = Math.min(view.width, view.height) * LARGEST_LETTER
  const [across, along] = beat.kind === "outro" ? [0.84, 0.66] : [0.7, 0.44]
  const whole = (view.width * across) / width
  const readable = view.width / (NARROW_COLUMNS * CHAR_WIDTH)
  const isCut = beat.kind !== "outro" && isNarrow(view) && whole < readable
  const fit = Math.min(isCut ? readable : whole, (view.height * along) / height, largest)
  const typed = clamp01((time - beat.typedFrom) / Math.max(0.01, beat.typedTo - beat.typedFrom))
  const single = height < ROW_HEIGHT * 1.5
  const centre = (beat.left + beat.right) / 2
  // while it waits, the camera keeps creeping in
  const waited = 1 - Math.exp(-Math.max(0, time - Math.max(0, beat.at)) / 4)
  const scale = fit * (calm ? 0.9 : beat.shot.zoom * (1 + waited * 0.07))
  const caret = beat.stops.length > 0 ? caretAt(beat.stops, time) : mix(beat.left, beat.right, typed)
  let x = centre + (single && !calm ? (typed - 0.5) * width * 0.12 : 0)
  if (isCut) {
    // from the start of the line to its end, with the caret well right of the middle, so that the
    // words before it can still be read
    const half = view.width / 2 / scale
    const [first, last] = [beat.left + half * 0.7, beat.right - half * 0.6]
    x = single ? Math.max(first, Math.min(last, caret - half * 0.5)) : first
  }
  return {
    x,
    y: mix(beat.top, beat.bottom, single ? 0.5 : 0.38 + typed * 0.24),
    scale,
    yaw: calm ? 0 : beat.shot.yaw * (1 - waited * 0.3),
    pitch: calm ? 0 : beat.shot.pitch * (1 - waited * 0.2),
    roll: calm ? 0 : beat.shot.roll,
    lampX: single ? caret : isCut ? x : mix(centre, beat.right, typed * 0.3),
    focus: height / 2,
    lampY: single ? (beat.top + beat.bottom) / 2 : mix(beat.top, beat.bottom, 0.2 + typed * 0.6),
  }
}

/** `calm` is for people who asked for less motion: the camera stays straight and only moves on. */
export function cameraAt(
  scene: Scene,
  view: { width: number; height: number },
  time: number,
  calm = false
): Camera {
  let index = 0
  while (index + 1 < scene.beats.length) {
    const next = scene.beats[index + 1]
    if (time < next.at - next.lead) break
    index += 1
  }
  const beat = scene.beats[index]
  const to = poseAt(beat, view, time, calm)
  const travel = beat.lead + beat.tail
  const arrival = index === 0 || travel <= 0 ? 1 : smooth(clamp01((time - beat.at + beat.lead) / travel))
  const from = arrival < 1 ? poseAt(scene.beats[index - 1], view, time, calm) : to
  // a long way is flown in a small arc, away from the code and back
  const way = Math.hypot((to.x - from.x) * 0.3, to.y - from.y)
  const arc = calm ? 0 : Math.sin(arrival * Math.PI) * Math.min(0.3, way * 0.03)
  const hand = calm ? 0 : 1
  return {
    x: mix(from.x, to.x, arrival) + hand * sway(time, 1) * 0.06,
    y: mix(from.y, to.y, arrival) + hand * sway(time, 4) * 0.05,
    scale: Math.exp(mix(Math.log(from.scale), Math.log(to.scale), arrival)) * (1 - arc),
    yaw: (mix(from.yaw, to.yaw, arrival) + hand * sway(time, 2) * 0.9) * RADIANS,
    pitch: (mix(from.pitch, to.pitch, arrival) + hand * sway(time, 5) * 0.7) * RADIANS,
    roll: (mix(from.roll, to.roll, arrival) + hand * sway(time, 3) * 0.35) * RADIANS,
    lampX: mix(from.lampX, to.lampX, arrival),
    lampY: mix(from.lampY, to.lampY, arrival),
    focus: mix(from.focus, to.focus, arrival),
    beat: index,
    arrival,
  }
}

/** Pixels per em when the camera has arrived at a beat and stands still. */
export function restingScale(beat: Beat, view: { width: number; height: number }) {
  return poseAt(beat, view, beat.typedTo, true).scale
}

export type Projection = {
  /** How far the camera is from the page, in ems. */
  distance: number
  /** Sets `out` to where a point of the page lands, as the canvas transform of one em there. */
  at: (x: number, y: number, depth: number, out: Float64Array) => boolean
}

/**
 * A page seen in perspective. A canvas can only shift, scale and slant, so every letter gets the
 * slant that the perspective has at its own spot; letters are small enough for that to be exact.
 */
export function projection(camera: Camera, view: { width: number; height: number }, centreY = 0.5): Projection {
  const { yaw, pitch, roll, scale } = camera
  const [cy, sy, cp, sp, cr, sr] = [yaw, yaw, pitch, pitch, roll, roll].map((angle, index) =>
    index % 2 === 0 ? Math.cos(angle) : Math.sin(angle)
  )
  // the page's right, down and backward directions, turned by yaw, then pitch, then roll
  const turn = (x: number, y: number, z: number) => {
    const x1 = x * cy + z * sy
    const z1 = -x * sy + z * cy
    const y2 = y * cp - z1 * sp
    return [x1 * cr - y2 * sr, x1 * sr + y2 * cr, y * sp + z1 * cp]
  }
  const right = turn(1, 0, 0)
  const down = turn(0, 1, 0)
  const back = turn(0, 0, 1)
  const distance = (Math.max(view.width, view.height * 0.8) / scale) * 1.05
  const originX = view.width / 2
  const originY = view.height * centreY

  return {
    distance,
    at(x, y, depth, out) {
      const dx = x - camera.x
      const dy = y - camera.y
      const px = right[0] * dx + down[0] * dy + back[0] * depth
      const py = right[1] * dx + down[1] * dy + back[1] * depth
      const pz = right[2] * dx + down[2] * dy + back[2] * depth
      const reach = distance + pz
      if (reach < distance * 0.18) return false
      const k = (distance / reach) * scale
      out[0] = k * (right[0] - (px * right[2]) / reach)
      out[1] = k * (right[1] - (py * right[2]) / reach)
      out[2] = k * (down[0] - (px * down[2]) / reach)
      out[3] = k * (down[1] - (py * down[2]) / reach)
      out[4] = originX + px * k
      out[5] = originY + py * k
      return true
    },
  }
}
