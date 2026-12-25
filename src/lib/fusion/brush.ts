import { clamp, type Rect } from "@/lib/fusion/camera"
import type { FilmLine, Word } from "@/lib/fusion/film"

/** `font` is all of a CSS font but its size, with `$` in its place. */
export type Measure = (text: string, font: string, size: number) => number
export type Paint = string | CanvasGradient
type Align = "left" | "center" | "right"

/** Text smaller than this many pixels is only a grey haze, not worth the time. */
const SMALLEST_TEXT = 2.2

/** Draws on the plane of a scene, and leaves out what is not in the picture. */
export class Brush {
  readonly ctx: CanvasRenderingContext2D
  /** The part of the plane that is in the picture. */
  readonly region: Rect
  /** Pixels per unit of the plane. */
  readonly scale: number

  constructor(ctx: CanvasRenderingContext2D, region: Rect, scale: number) {
    this.ctx = ctx
    this.region = region
    this.scale = scale
  }

  sees(x: number, y: number, w: number, h: number) {
    const { region } = this
    return x < region.x + region.w && x + w > region.x && y < region.y + region.h && y + h > region.y
  }

  /** Fills everything there is to see. */
  flood(paint: Paint) {
    const { x, y, w, h } = this.region
    this.ctx.fillStyle = paint
    this.ctx.fillRect(x - 2, y - 2, w + 4, h + 4)
  }

  box(x: number, y: number, w: number, h: number, paint: Paint, radius: number | number[] = 0) {
    if (w <= 0 || h <= 0 || !this.sees(x, y, w, h)) return
    this.ctx.fillStyle = paint
    if (radius === 0) {
      this.ctx.fillRect(x, y, w, h)
      return
    }
    this.ctx.beginPath()
    this.ctx.roundRect(x, y, w, h, radius)
    this.ctx.fill()
  }

  frame(x: number, y: number, w: number, h: number, paint: Paint, thickness: number, radius: number | number[] = 0) {
    if (w <= 0 || h <= 0 || !this.sees(x - thickness, y - thickness, w + thickness * 2, h + thickness * 2)) return
    this.ctx.strokeStyle = paint
    this.ctx.lineWidth = thickness
    this.ctx.beginPath()
    this.ctx.roundRect(x, y, w, h, radius)
    this.ctx.stroke()
  }

  /** A soft shadow, made of a few see-through boxes: a real one takes far longer to draw. */
  shadow(x: number, y: number, w: number, h: number, radius: number, size: number, strength = 0.2) {
    if (!this.sees(x - size, y - size, w + size * 2, h + size * 2)) return
    const steps = 8
    for (let step = 0; step < steps; step += 1) {
      const grow = size * (1 - step / steps)
      this.box(
        x - grow,
        y - grow + size * 0.35,
        w + grow * 2,
        h + grow * 2,
        `rgba(0,0,0,${strength / steps})`,
        radius + grow
      )
    }
  }

  circle(x: number, y: number, radius: number, paint: Paint) {
    if (radius <= 0 || !this.sees(x - radius, y - radius, radius * 2, radius * 2)) return
    this.ctx.fillStyle = paint
    this.ctx.beginPath()
    this.ctx.arc(x, y, radius, 0, Math.PI * 2)
    this.ctx.fill()
  }

  /** A stroke through points, for icons. */
  line(points: readonly (readonly [number, number])[], paint: Paint, thickness: number) {
    const xs = points.map(([x]) => x)
    const ys = points.map(([, y]) => y)
    const [x, y] = [Math.min(...xs), Math.min(...ys)]
    if (!this.sees(x - thickness, y - thickness, Math.max(...xs) - x + thickness * 2, Math.max(...ys) - y + thickness * 2)) return
    const { ctx } = this
    ctx.strokeStyle = paint
    ctx.lineWidth = thickness
    ctx.lineCap = "round"
    ctx.lineJoin = "round"
    ctx.beginPath()
    points.forEach(([px, py], index) => (index === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)))
    ctx.stroke()
  }

  ring(x: number, y: number, radius: number, paint: Paint, thickness: number, from = 0, to = Math.PI * 2) {
    if (!this.sees(x - radius - thickness, y - radius - thickness, (radius + thickness) * 2, (radius + thickness) * 2)) return
    this.ctx.strokeStyle = paint
    this.ctx.lineWidth = thickness
    this.ctx.lineCap = "round"
    this.ctx.beginPath()
    this.ctx.arc(x, y, radius, from, to)
    this.ctx.stroke()
  }

  /** `y` is where the letters stand. */
  text(text: string, x: number, y: number, font: string, size: number, paint: Paint, align: Align = "left") {
    if (!text || size * this.scale < SMALLEST_TEXT) return
    const { region, ctx } = this
    if (y - size * 1.2 > region.y + region.h || y + size * 0.5 < region.y) return
    if (align === "left" && x > region.x + region.w) return
    ctx.font = font.replace("$", `${size}px`)
    ctx.textAlign = align
    ctx.fillStyle = paint
    ctx.fillText(text, x, y)
  }

  /** Draws with a see-through hand. */
  faded(alpha: number, draw: () => void) {
    if (alpha <= 0) return
    const before = this.ctx.globalAlpha
    this.ctx.globalAlpha = before * Math.min(1, alpha)
    draw()
    this.ctx.globalAlpha = before
  }

  /** Draws with everything moved and scaled around a point. */
  moved(dx: number, dy: number, zoom: number, around: readonly [number, number], draw: (brush: Brush) => void) {
    const { ctx, region } = this
    const [ax, ay] = around
    ctx.save()
    ctx.translate(ax + dx, ay + dy)
    ctx.scale(zoom, zoom)
    ctx.translate(-ax, -ay)
    const inside = {
      x: (region.x - ax - dx) / zoom + ax,
      y: (region.y - ay - dy) / zoom + ay,
      w: region.w / zoom,
      h: region.h / zoom,
    }
    draw(new Brush(ctx, inside, this.scale * zoom))
    ctx.restore()
  }

  /** Draws something that has its own plane, of which `crop` is shown in `box`. */
  window(box: Rect, crop: Rect, radius: number, draw: (brush: Brush) => void) {
    if (box.w <= 0 || box.h <= 0 || !this.sees(box.x, box.y, box.w, box.h)) return
    const { ctx, region } = this
    const zoom = box.w / crop.w
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(box.x, box.y, box.w, box.h, radius)
    ctx.clip()
    ctx.translate(box.x, box.y)
    ctx.scale(zoom, zoom)
    ctx.translate(-crop.x, -crop.y)
    const left = Math.max(region.x, box.x)
    const top = Math.max(region.y, box.y)
    const inside = {
      x: crop.x + (left - box.x) / zoom,
      y: crop.y + (top - box.y) / zoom,
      w: (Math.min(region.x + region.w, box.x + box.w) - left) / zoom,
      h: (Math.min(region.y + region.h, box.y + box.h) - top) / zoom,
    }
    draw(new Brush(ctx, inside, this.scale * zoom))
    ctx.restore()
  }

  /** A picture that fills a box, cut off where it does not fit. */
  image(image: HTMLImageElement, box: Rect, radius = 0) {
    if (!this.sees(box.x, box.y, box.w, box.h)) return
    const { naturalWidth: width, naturalHeight: height } = image
    if (!width || !height) return
    const zoom = Math.min(width / box.w, height / box.h)
    const { ctx } = this
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(box.x, box.y, box.w, box.h, radius)
    ctx.clip()
    ctx.drawImage(
      image,
      (width - box.w * zoom) / 2,
      (height - box.h * zoom) / 2,
      box.w * zoom,
      box.h * zoom,
      box.x,
      box.y,
      box.w,
      box.h
    )
    ctx.restore()
  }

  /** An icon drawn on a grid of `grid` by `grid`. */
  icon(path: Path2D, x: number, y: number, size: number, grid: number, paint: Paint) {
    if (!this.sees(x, y, size, size)) return
    const { ctx } = this
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(size / grid, size / grid)
    ctx.fillStyle = paint
    ctx.fill(path)
    ctx.restore()
  }
}

export type PlacedWord = Word & { x: number; y: number; w: number; font: string }

/** Words laid out in rows. */
export type Block = {
  words: PlacedWord[]
  /** Around the letters. */
  bounds: Rect
  size: number
  leading: number
  rows: number
}

type Setting = {
  x: number
  /** The top of the first row. */
  y: number
  width: number
  font: string
  size: number
  /** Between rows, as a part of the size. */
  leading?: number
  align?: "left" | "center"
  /** Between two words; a space if there is none. */
  gap?: number
  /** Some words can be set in another font. */
  fontOf?: (index: number) => string
}

/** Breaks words over rows. Only a word wider than a whole row can stick out. */
export function setWords(measure: Measure, words: readonly Word[], setting: Setting): Block {
  const { x, y, width, font, size, leading = 1.25, align = "left", fontOf = () => font } = setting
  const space = setting.gap ?? measure(" ", font, size)
  const rows: PlacedWord[][] = [[]]
  let across = 0
  words.forEach((word, index) => {
    const own = fontOf(index)
    const w = measure(word.text, own, size)
    const gap = word.glued || rows[rows.length - 1].length === 0 ? 0 : space
    if (rows[rows.length - 1].length > 0 && across + gap + w > width) {
      rows.push([])
      across = 0
    } else {
      across += gap
    }
    const row = rows.length - 1
    rows[row].push({ ...word, x: across, y: y + (row + 0.5) * size * leading + size * 0.34, w, font: own })
    across += w
  })
  const widths = rows.map((row) => (row.length > 0 ? row[row.length - 1].x + row[row.length - 1].w : 0))
  const widest = Math.max(0, ...widths)
  const start = (index: number) => x + (align === "center" ? (width - widths[index]) / 2 : 0)
  return {
    words: rows.flatMap((row, index) => row.map((word) => ({ ...word, x: word.x + start(index) }))),
    bounds: {
      x: align === "center" ? x + (width - widest) / 2 : x,
      y,
      w: widest,
      h: rows.length * size * leading,
    },
    size,
    leading,
    rows: rows.length,
  }
}

/** The part of a word that is written at a time. */
export function writtenPart(word: Word, time: number) {
  if (time < word.from) return ""
  if (time >= word.to) return word.text
  const letters = Array.from(word.text)
  return letters.slice(0, Math.ceil((letters.length * (time - word.from)) / Math.max(0.01, word.to - word.from))).join("")
}

/** All words that are complete at a time. */
export const writtenWords = (line: FilmLine, time: number) =>
  line.words
    .filter((word) => time >= word.to)
    .map((word, index) => (word.glued || index === 0 ? word.text : ` ${word.text}`))
    .join("")

/** Writes a block letter by letter. */
export function typeBlock(brush: Brush, block: Block, time: number, paint: Paint | ((index: number) => Paint)) {
  block.words.forEach((word, index) => {
    if (time < word.from) return
    brush.text(
      writtenPart(word, time),
      word.x,
      word.y,
      word.font,
      block.size,
      typeof paint === "function" ? paint(index) : paint
    )
  })
}

/** Lets the words of a block come up one by one. */
export function riseBlock(brush: Brush, block: Block, time: number, paint: Paint) {
  for (const word of block.words) {
    const there = clamp((time - word.from) / 0.22)
    if (there <= 0) continue
    brush.faded(there, () =>
      brush.text(word.text, word.x, word.y + (1 - there) * block.size * 0.22, word.font, block.size, paint)
    )
  }
}

/** Where the caret stands: after the last letter written, at the height of its row. */
export function caretOf(measure: Measure, block: Block, time: number) {
  const [first] = block.words
  if (!first) return { x: block.bounds.x, y: block.bounds.y + block.size * 0.96 }
  const last = block.words.filter((word) => time >= word.from).pop()
  if (!last) return { x: first.x, y: first.y }
  const written = writtenPart(last, time)
  return { x: last.x + (written === last.text ? last.w : measure(written, last.font, block.size)), y: last.y }
}

/** A caret stands still while there is writing, and blinks while it waits. */
export function isCaretOn(lines: readonly FilmLine[], time: number) {
  if (lines.some((line) => time >= line.at && time < line.typedTo + 0.35)) return true
  return time - Math.floor(time) < 0.55
}
