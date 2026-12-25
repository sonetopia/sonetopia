import { clamp } from "@/lib/fusion/camera"
import { pick, pickWeighted, randomFrom } from "@/lib/fusion/random"
import type { LyricLine } from "@/lib/lyrics"

/**
 * The song as a film that goes from one app to the next: which app shows which lines, when every
 * word is there, and how the camera gets from one to the other. The seed decides everything that is
 * left to chance, so the same seed always gives the same film.
 */

export type SceneId =
  | "word"
  | "google"
  | "lockscreen"
  | "newspaper"
  | "maps"
  | "calendar"
  | "excel"
  | "editor"
  | "notes"
/** The picture is a phone held upright, or a screen. */
export type Shape = "tall" | "wide"
export const shapeOf = ({ width, height }: { width: number; height: number }): Shape =>
  width < height ? "tall" : "wide"

/** Which scenes there are, the shapes each one fits, and the words that bring it to mind. */
export const CAST: readonly { id: SceneId; fits: readonly Shape[]; hints: RegExp }[] = [
  {
    id: "word",
    fits: ["tall", "wide"],
    hints: /\b(write|wrote|written|letter|words?|story|stories|page|read|book|name|tulis|menulis|surat|kata|cerita|kisah|baca|buku|nama|puisi)\b/i,
  },
  {
    id: "google",
    fits: ["tall", "wide"],
    hints: /\?|\b(search|find|found|looking|where|who|why|what|how|ask|answer|cari|mencari|kucari|temukan|mana|siapa|kenapa|mengapa|apa|apakah|bagaimana|tanya|jawab)\b/i,
  },
  {
    id: "lockscreen",
    fits: ["tall"],
    hints: /\b(call|phone|message|text me|tonight|night|sleep|awake|wake|miss you|hello|goodbye|telepon|kabar|pesan|hubungi|malam|tidur|bangun|rindu|kangen|halo|pamit)\b/i,
  },
  {
    id: "newspaper",
    fits: ["tall", "wide"],
    hints: /\b(news|world|today|yesterday|say|said|tell|told|truth|lie|lies|history|famous|berita|dunia|kemarin|kabar|bilang|kata|bohong|dusta|sejarah|koran)\b/i,
  },
  {
    id: "maps",
    fits: ["tall", "wide"],
    hints: /\b(road|street|way|home|city|town|far|away|drive|ride|run|go|going|gone|leave|left|come back|lost|jalan|berjalan|pulang|pulanglah|kota|rumah|jauh|pergi|arah|tujuan|kembali|tersesat|langkah)\b/i,
  },
  {
    id: "calendar",
    fits: ["tall", "wide"],
    hints: /\b(day|days|time|year|years|tomorrow|someday|forever|always|never|monday|friday|saturday|sunday|summer|december|wait|hari|waktu|esok|besok|lusa|nanti|tahun|selamanya|selalu|minggu|senin|bulan|menunggu|tunggu|janji)\b/i,
  },
  {
    id: "excel",
    fits: ["tall", "wide"],
    hints: /\b(count|number|one|two|three|hundred|thousand|million|every|all|more|less|enough|hitung|angka|satu|dua|tiga|seratus|seribu|ribu|sejuta|semua|setiap|lebih|kurang|cukup)\b/i,
  },
  {
    id: "editor",
    fits: ["tall", "wide"],
    hints: /\b(movie|film|scene|picture|play|rewind|again|remember|memory|memories|dream|dreams|adegan|gambar|putar|ulang|lagi|ingat|kenangan|kenang|mimpi|bermimpi)\b/i,
  },
  {
    id: "notes",
    fits: ["tall", "wide"],
    hints: /\b(note|notes|write|wrote|secret|secrets|feel|feeling|heart|sorry|wish|promise|list|catat|catatan|tulis|kutulis|rahasia|rasa|perasaan|hati|hatiku|maaf|ingin|janji)\b/i,
  },
]

export type Word = {
  text: string
  /** Written against the one before it, as in languages without spaces. */
  glued: boolean
  /** Seconds into the song between which it is written. */
  from: number
  to: number
}

export type FilmLine = {
  text: string
  words: Word[]
  at: number
  /** All of it is written. */
  typedTo: number
  /** The next line starts, or the music goes on without words. */
  until: number
}

export type Cut = {
  /**
   * `outof`: the camera backs off, and the last scene turns out to be a picture in this one.
   * `into`: the camera dives into a picture in the last scene, and that is this one.
   * `whip`: the camera swings from one to the other.
   */
  kind: "outof" | "into" | "whip"
  from: number
  to: number
  /** Which way a whip goes. */
  direction: readonly [number, number]
}

export type Act = {
  scene: SceneId
  /** Shows the title and the artist, as its two lines, instead of lyrics. */
  isTitle: boolean
  /** Decides how the scene looks. */
  seed: number
  lines: FilmLine[]
  /** How it comes on. The first one is simply there. */
  cut: Cut | null
  /** The neighbour that is a picture in this scene, above or below its lines. */
  picture: "last" | "next" | null
  /** The camera starts to leave for the next one, and the next one has taken over. */
  leaves: number
  end: number
}

export type Film = {
  acts: Act[]
  shape: Shape
  title: string
  artist: string
  duration: number
}

const SECONDS_PER_WORD = 0.52
const MOST_LINES = 4
/** Seconds without a new line after which the song goes on in another scene. */
const SECTION_GAP = 7
/** Seconds a scene is meant to stay, before the line it is in the middle of ends. */
const STAY: readonly [number, number] = [3.6, 7]
/** A scene shorter than this is over before anyone has seen what it is. */
const SHORTEST_STAY = 2.2
/** Seconds of music without words that are worth showing the title in. */
const LONG_PAUSE = 11
/** The title takes the stage this long after the last word. */
const TITLE_DELAY = 2.6
const SHORTEST_INTRO = 2.5
const WHIPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const

/** Written without spaces, so a line can be broken after any letter. */
const UNSPACED = /[\u2e80-\u303e\u3041-\u33ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uff60]/

/** The words of a line, each with its share of the time the line is written in. */
export function wordsOf(text: string, from: number, to: number): Word[] {
  const parts = text
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((word) =>
      UNSPACED.test(word)
        ? Array.from(word).map((letter, index) => ({ text: letter, glued: index > 0 }))
        : [{ text: word, glued: false }]
    )
  // a long word takes longer to sing, but not in proportion
  const weights = parts.map((part) => 1.6 + Math.min(10, Array.from(part.text).length))
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  let passed = 0
  return parts.map((part, index) => {
    const start = from + ((to - from) * passed) / total
    passed += weights[index]
    const end = from + ((to - from) * passed) / total
    // it is there a little before the next one starts, like someone who types in bursts
    return { ...part, from: start, to: start + (end - start) * 0.72 }
  })
}

function lineOf(text: string, at: number, until: number, typed: number): FilmLine {
  return { text, words: wordsOf(text, at, at + typed), at, until, typedTo: at + typed }
}

function sungLines(lyrics: LyricLine[], end: number): FilmLine[] {
  return lyrics.flatMap((line, index) => {
    const text = line.text.trim()
    if (!text) return []
    const until = lyrics[index + 1]?.time ?? Math.max(line.time + 4, end)
    const length = Math.max(0.1, until - line.time)
    const words = wordsOf(text, 0, 1).length
    return [lineOf(text, line.time, until, Math.min(length * 0.78, 0.3 + words * SECONDS_PER_WORD))]
  })
}

/** Which lines share a scene. */
function groupsOf(lines: FilmLine[], random: () => number): FilmLine[][] {
  const groups: { lines: FilmLine[]; isBroken: boolean }[] = []
  let current: FilmLine[] = []
  let stay = STAY[0] + (STAY[1] - STAY[0]) * random()
  lines.forEach((line, index) => {
    current.push(line)
    const next = lines[index + 1]
    const isBroken = !next || next.at - line.at > SECTION_GAP || next.at - line.until > 1.5
    const stayed = (next?.at ?? line.until) - current[0].at
    if (!isBroken && current.length < MOST_LINES && stayed < stay) return
    const before = groups[groups.length - 1]
    if (before && !before.isBroken && stayed < SHORTEST_STAY && before.lines.length + current.length <= MOST_LINES) {
      before.lines.push(...current)
      before.isBroken = isBroken
    } else {
      groups.push({ lines: current, isBroken })
    }
    current = []
    stay = STAY[0] + (STAY[1] - STAY[0]) * random()
  })
  return groups.map((group) => group.lines)
}

type Meta = { title: string; artist: string; duration: number }
type Part = { lines: FilmLine[]; isTitle: boolean }

/** The title and the artist, written one after the other. */
function titlePart({ title, artist }: Meta, from: number, until: number): Part {
  const length = Math.min((until - from) * 0.6, Math.max(1.6, (title.length + artist.length) * 0.075))
  const half = artist ? from + length * 0.62 : until
  const lines = [lineOf(title || "Untitled", from, half, length * 0.58)]
  if (artist) lines.push(lineOf(artist, half, until, length * 0.34))
  return { lines, isTitle: true }
}

function cutBetween(before: Part, after: Part, kind: Cut["kind"], direction: Cut["direction"]): Cut {
  const [first] = after.lines
  const written = before.lines[before.lines.length - 1].typedTo
  const pace = kind === "whip" ? 0.75 : 1
  // it sets off after the last word when there is time, and has arrived early in the new line
  const lead = clamp((first.at - written) * 0.6, 0.18, 0.55) * pace
  const tail = clamp((first.until - first.at) * 0.17, 0.2, 0.42) * pace
  return { kind, from: first.at - lead, to: first.at + tail, direction }
}

/** The part of a song a video is made of: up to and including line `last`, until `end` seconds. */
type Clip = { last: number; end: number }

export function buildFilm(song: LyricLine[], meta: Meta, shape: Shape, seed: number, clip?: Clip): Film {
  const lyrics = clip ? song.slice(0, clip.last + 1) : song
  const end = clip?.end ?? meta.duration
  const lines = sungLines(lyrics, end)
  const groups = groupsOf(lines, randomFrom(seed))

  const parts: Part[] = []
  const firstAt = lines[0]?.at ?? Math.max(end, SHORTEST_INTRO)
  if (firstAt >= SHORTEST_INTRO) parts.push(titlePart(meta, 0.2, firstAt))
  groups.forEach((group, index) => {
    parts.push({ lines: group, isTitle: false })
    const written = group[group.length - 1].typedTo
    const next = groups[index + 1]?.[0].at ?? end
    if (next - written > LONG_PAUSE) parts.push(titlePart(meta, written + TITLE_DELAY, next))
  })

  const pool = CAST.filter((scene) => scene.fits.includes(shape))
  const recent: SceneId[] = []
  const acts: Act[] = []
  parts.forEach((part, index) => {
    // every scene has its own chance, so that a video that stops earlier has the same ones until then
    const random = randomFrom(seed ^ Math.imul(index + 1, 0x9e3779b1))
    const text = part.lines.map((line) => line.text).join(" ")
    // never the same twice in a row, and what was on a little earlier less often
    const lately = recent.slice(1, Math.ceil(pool.length / 2))
    const choice = pickWeighted(
      random,
      pool.filter((scene) => pool.length === 1 || scene.id !== recent[0]),
      (scene) => (!part.isTitle && scene.hints.test(text) ? 3 : 1) * (lately.includes(scene.id) ? 0.25 : 1)
    )
    recent.unshift(choice.id)
    const act: Act = {
      scene: choice.id,
      isTitle: part.isTitle,
      seed: Math.floor(random() * 4294967296),
      lines: part.lines,
      cut: null,
      picture: null,
      leaves: Infinity,
      end: Infinity,
    }
    const before = acts[index - 1]
    const kind = pickWeighted(random, ["outof", "into", "whip"] as const, (item) =>
      item === "whip" ? 0.7 : item === "into" && before?.picture ? 0 : 1
    )
    const direction = pick(random, WHIPS)
    if (before) {
      act.cut = cutBetween(before, part, kind, direction)
      before.leaves = act.cut.from
      before.end = act.cut.to
      if (kind === "outof") act.picture = "last"
      if (kind === "into") before.picture = "next"
    }
    acts.push(act)
  })
  return { acts, shape, title: meta.title, artist: meta.artist, duration: meta.duration }
}

/** The scene that is on, or coming on, at a time. */
export function actAt({ acts }: Film, time: number) {
  let index = 0
  while (index + 1 < acts.length && time >= (acts[index + 1].cut?.from ?? Infinity)) index += 1
  return index
}
