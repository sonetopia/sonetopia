import type { LyricLine, Lyrics } from "@/lib/lyrics"
import { SANS, drawLogo, ellipsize } from "@/lib/video-export/frame-kit"
import { tapLine, type Selection } from "@/lib/video-export/lyric-range"
import { wrapText } from "@/lib/video-export/range"

// 4:5, the tallest picture an Instagram post shows whole.
export const CARD_WIDTH = 1080
export const CARD_HEIGHT = 1350
export const MAX_CARD_LINES = 5

/* ---------- which lines ---------- */

/** Every line of the lyrics, timed or not. `time` only holds the line's place in the text. */
export function cardLines(lyrics: Lyrics): LyricLine[] {
  if (lyrics.kind === "instrumental") return []
  const texts =
    lyrics.kind === "synced" ? lyrics.lines.map((line) => line.text) : lyrics.text.split(/\r?\n/)
  return texts.map((text, index) => ({ time: index, text: text.trim() }))
}

export function selectedTexts(lines: LyricLine[], selection: Selection | null): string[] {
  if (!selection) return []
  return lines
    .slice(selection.first, selection.last + 1)
    .map((line) => line.text)
    .filter(Boolean)
}

/** The line being sung, or the closest one with words in it. */
export function startingSelection(lines: LyricLine[], playing: number): Selection | null {
  let index = Math.min(playing, lines.length - 1)
  while (index >= 0 && !lines[index].text) index -= 1
  if (index < 0) index = lines.findIndex((line) => line.text)
  return index < 0 ? null : { first: index, last: index }
}

/** Works like picking the lines of a video, but starts over at the tapped line past the maximum. */
export function tapCardLine(
  lines: LyricLine[],
  selection: Selection | null,
  tapped: number
): Selection | null {
  const next = tapLine(lines, selection, tapped, lines.length)
  if (selectedTexts(lines, next).length > MAX_CARD_LINES) return { first: tapped, last: tapped }
  return next
}

/* ---------- colours ---------- */

type Rgb = [number, number, number]

const BRAND: Rgb = [210, 96, 26]
const BLACK: Rgb = [0, 0, 0]
const MIN_CONTRAST = 4.5
const MAX_COVER_COLORS = 4
/** Below this difference between the strongest and weakest channel, a colour looks grey. */
const GREY_CHROMA = 28

const toHex = (rgb: Rgb) =>
  `#${rgb.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`

/** Contrast of white text on this colour (WCAG). */
export function contrastWithWhite([r, g, b]: Rgb) {
  const [lr, lg, lb] = [r, g, b].map((value) => {
    const c = value / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 1.05 / (0.2126 * lr + 0.7152 * lg + 0.0722 * lb + 0.05)
}

/** The same colour, as dark as it has to be for white text. */
function readable(rgb: Rgb): Rgb {
  let out = rgb
  while (contrastWithWhite(out) < MIN_CONTRAST) out = out.map((value) => value * 0.94) as Rgb
  return out
}

const chromaOf = (rgb: Rgb) => Math.max(...rgb) - Math.min(...rgb)

/** Pastels turn muddy when darkened, so the paler a colour is, the more white it loses first. */
function withoutWhite(rgb: Rgb): Rgb {
  if (chromaOf(rgb) <= GREY_CHROMA) return rgb
  const max = Math.max(...rgb)
  const white = Math.min(...rgb) ** 2 / 255
  return rgb.map((value) => ((value - white) / (max - white)) * max) as Rgb
}

const distance = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/**
 * Background colours for a card, most fitting first: the cover's own main colours, then
 * Sonetopia's orange and black. `pixels` is RGBA data, as `getImageData` returns it.
 */
export function cardColors(pixels: ArrayLike<number>): string[] {
  // pixels of a similar hue count as one colour; greys have no hue, so they share a bucket
  const buckets = new Map<number, { weight: number; sum: Rgb }>()
  let total = 0
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue
    const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]]
    const max = Math.max(r, g, b)
    const chroma = chromaOf([r, g, b])
    let key = -1
    if (chroma > GREY_CHROMA) {
      const hue =
        max === r ? ((g - b) / chroma + 6) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4
      key = Math.floor(hue * 2)
    }
    // vivid pixels say more about a cover than its shadows and greys
    const weight = 0.15 + chroma / 255
    const bucket = buckets.get(key) ?? { weight: 0, sum: [0, 0, 0] }
    bucket.weight += weight
    bucket.sum = [bucket.sum[0] + r * weight, bucket.sum[1] + g * weight, bucket.sum[2] + b * weight]
    buckets.set(key, bucket)
    total += weight
  }

  const picked: Rgb[] = []
  for (const { weight, sum } of [...buckets.values()].sort((a, b) => b.weight - a.weight)) {
    if (picked.length === MAX_COVER_COLORS || weight / total < 0.05) break
    const color = readable(withoutWhite(sum.map((value) => value / weight) as Rgb))
    if (picked.every((other) => distance(other, color) > 48)) picked.push(color)
  }
  for (const color of [readable(BRAND), BLACK]) {
    if (picked.every((other) => distance(other, color) > 48)) picked.push(color)
  }
  return picked.map(toHex)
}

/** The cover shrunk to a handful of pixels; empty when there is no cover or it cannot be read. */
export function samplePixels(image: HTMLImageElement | null): ArrayLike<number> {
  const size = 40
  const canvas = document.createElement("canvas")
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext("2d")
  if (!image || !ctx) return []
  try {
    ctx.drawImage(image, 0, 0, size, size)
    return ctx.getImageData(0, 0, size, size).data
  } catch {
    return []
  }
}

/* ---------- lyrics layout ---------- */

type Measure = (text: string) => number

const SIZES = [116, 104, 92, 82, 72, 64, 56, 50, 44]
const LEADING = 1.14
/** Space between two lyric lines, on top of the leading, so a wrapped line still reads as one. */
const LINE_GAP = 0.42
/** Chinese and Japanese put no spaces between words, so a line may break after any character. */
const UNSPACED = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/

/** Wraps to `maxWidth`. `split` tells that a word was too long and had to be cut in two. */
export function wrapLyric(measure: Measure, text: string, maxWidth: number) {
  const rows: string[] = []
  let row = ""
  let split = false
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = row ? `${row} ${word}` : word
    if (measure(joined) <= maxWidth) {
      row = joined
      continue
    }
    const unspaced = UNSPACED.test(word)
    if (!unspaced) {
      if (row) rows.push(row)
      row = ""
      if (measure(word) <= maxWidth) {
        row = word
        continue
      }
      split = true
    }
    if (row) row += " "
    for (const char of word) {
      if (row && measure(row + char) > maxWidth) {
        rows.push(row.trimEnd())
        row = ""
      }
      row += char
    }
  }
  if (row) rows.push(row)
  return { rows, split }
}

/** The same number of rows, but about equally long, so no single word is left on the last one. */
export function balanceLyric(measure: Measure, text: string, maxWidth: number): string[] {
  const { rows, split } = wrapLyric(measure, text, maxWidth)
  if (rows.length < 2 || split) return rows
  let best = rows
  for (let width = maxWidth * 0.96; width > maxWidth / 2; width -= maxWidth * 0.04) {
    const next = wrapLyric(measure, text, width)
    if (next.split || next.rows.length > rows.length) break
    best = next.rows
  }
  return best
}

const blockHeight = (lines: string[][], size: number) =>
  lines.reduce((sum, rows) => sum + rows.length, 0) * size * LEADING +
  Math.max(0, lines.length - 1) * size * LINE_GAP

/** The biggest type that fits the box, so one short line fills the card like a poster. */
export function fitLyrics(
  measureAt: (size: number) => Measure,
  texts: string[],
  width: number,
  height: number
): { size: number; lines: string[][] } {
  let lines: string[][] = []
  let size = SIZES[0]
  for (size of SIZES) {
    const wrapped = texts.map((text) => wrapLyric(measureAt(size), text, width))
    lines = wrapped.map((item) => item.rows)
    if (!wrapped.some((item) => item.split) && blockHeight(lines, size) <= height) {
      return { size, lines: texts.map((text) => balanceLyric(measureAt(size), text, width)) }
    }
  }
  // Still too much at the smallest size (a whole paragraph on one line): cut the end off.
  let cut = false
  while (blockHeight(lines, size) > height) {
    lines[lines.length - 1].pop()
    if (lines[lines.length - 1].length === 0) lines.pop()
    cut = true
  }
  if (cut) {
    const last = lines[lines.length - 1]
    last[last.length - 1] += "…"
  }
  return { size, lines }
}

/* ---------- drawing ---------- */

const MARGIN = 84
const COVER_SIZE = 184
const BRAND_SIZE = 52
const LYRICS_TOP = MARGIN + COVER_SIZE + 72
const LYRICS_BOTTOM = CARD_HEIGHT - MARGIN - BRAND_SIZE - 64

export type LyricCard = {
  title: string
  artist: string
  /** The picked lines, without empty ones. */
  texts: string[]
  color: string
  cover: HTMLImageElement | null
  logo: HTMLImageElement | null
}

/** Canvas draws with a fallback font unless the face has been loaded first. */
export async function loadCardFonts() {
  await Promise.all(
    [500, 600, 700].map((weight) => document.fonts.load(`${weight} 48px ${SANS}`).catch(() => []))
  )
}

function drawCover(ctx: CanvasRenderingContext2D, { cover, logo }: LyricCard) {
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(MARGIN, MARGIN, COVER_SIZE, COVER_SIZE, 14)
  ctx.clip()
  if (cover) {
    const side = Math.min(cover.naturalWidth, cover.naturalHeight)
    ctx.drawImage(
      cover,
      (cover.naturalWidth - side) / 2,
      (cover.naturalHeight - side) / 2,
      side,
      side,
      MARGIN,
      MARGIN,
      COVER_SIZE,
      COVER_SIZE
    )
  } else {
    ctx.fillStyle = "rgba(255,255,255,0.16)"
    ctx.fillRect(MARGIN, MARGIN, COVER_SIZE, COVER_SIZE)
    const inset = COVER_SIZE * 0.24
    drawLogo(ctx, logo, MARGIN + inset, MARGIN + inset, COVER_SIZE - inset * 2, "#ffffff")
  }
  ctx.restore()
}

function drawHeading(ctx: CanvasRenderingContext2D, { title, artist }: LyricCard) {
  const x = MARGIN + COVER_SIZE + 36
  const width = CARD_WIDTH - MARGIN - x
  const titleHeight = 54
  const artistHeight = 48

  ctx.font = `600 46px ${SANS}`
  const rows = wrapText((text) => ctx.measureText(text).width, title, width, 2)
  let y = MARGIN + (COVER_SIZE - rows.length * titleHeight - artistHeight) / 2
  ctx.fillStyle = "#ffffff"
  for (const row of rows) {
    ctx.fillText(ellipsize(ctx, row, width), x, y + titleHeight / 2)
    y += titleHeight
  }
  ctx.font = `500 36px ${SANS}`
  ctx.fillStyle = "rgba(255,255,255,0.78)"
  ctx.fillText(ellipsize(ctx, artist, width), x, y + artistHeight / 2)
}

function drawLyrics(ctx: CanvasRenderingContext2D, { texts }: LyricCard) {
  const height = LYRICS_BOTTOM - LYRICS_TOP
  const { size, lines } = fitLyrics(
    (candidate) => (text) => {
      ctx.font = `700 ${candidate}px ${SANS}`
      return ctx.measureText(text).width
    },
    texts,
    CARD_WIDTH - MARGIN * 2,
    height
  )
  ctx.font = `700 ${size}px ${SANS}`
  ctx.fillStyle = "#ffffff"
  let y = LYRICS_TOP + (height - blockHeight(lines, size)) / 2
  for (const rows of lines) {
    for (const row of rows) {
      ctx.fillText(row, MARGIN, y + (size * LEADING) / 2)
      y += size * LEADING
    }
    y += size * LINE_GAP
  }
}

export function drawLyricCard(ctx: CanvasRenderingContext2D, card: LyricCard) {
  ctx.save()
  ctx.imageSmoothingQuality = "high"
  ctx.textBaseline = "middle"
  ctx.textAlign = "left"
  ctx.fillStyle = card.color
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)

  drawCover(ctx, card)
  drawHeading(ctx, card)
  drawLyrics(ctx, card)

  const brandTop = CARD_HEIGHT - MARGIN - BRAND_SIZE
  drawLogo(ctx, card.logo, MARGIN, brandTop, BRAND_SIZE, "#ffffff")
  ctx.font = `600 34px ${SANS}`
  ctx.fillStyle = "#ffffff"
  ctx.fillText("Sonetopia", MARGIN + BRAND_SIZE + 16, brandTop + BRAND_SIZE / 2)
  ctx.restore()
}
