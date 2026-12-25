import type { CodeTokenKind } from "@/lib/animated-lyrics"
import { LetterAtlas, freeCanvas, type Lettering, type Sprite } from "@/lib/cinematic/letter-atlas"
import { MOSAIC_SIDE, type Mosaic } from "@/lib/cinematic/mosaic"
import {
  CHAR_WIDTH,
  LARGEST_LETTER,
  ROW_HEIGHT,
  cameraAt,
  columnsOf,
  glyphsAt,
  dropOf,
  isNarrow,
  projection,
  restingScale,
  tiltOf,
  type Camera,
  type Glyph,
  type Projection,
  type Scene,
  type SceneLine,
} from "@/lib/cinematic/scene"
import { MONO, SANS } from "@/lib/video-export/frame-kit"

export type Rgb = [number, number, number]

const COLOR: Record<CodeTokenKind, Rgb> = {
  keyword: [187, 154, 247],
  control: [247, 118, 142],
  fn: [140, 176, 255],
  string: [176, 222, 128],
  number: [255, 176, 120],
  type: [72, 209, 232],
  property: [133, 232, 214],
  operator: [137, 221, 255],
  punct: [150, 160, 200],
  comment: [176, 186, 220],
  ident: [216, 224, 252],
  constant: [240, 196, 128],
}
const WHITE: Rgb = [255, 252, 246]
const ITALIC: ReadonlySet<CodeTokenKind> = new Set(["control", "comment", "constant"])
const GHOST_FONT = `800 $ ${SANS}`
const fontOf = (kind: CodeTokenKind, sung: boolean) =>
  `${ITALIC.has(kind) ? "italic " : ""}${sung ? 700 : 400} $ ${MONO}`

/** Seconds a new letter needs to land, and to cool down from white. */
const LANDING = 0.26
const COOLING = 0.45
const SOFT_SCALE = 1 / 3
const BLOOM_SCALE = 1 / 4
const DUST = 34
/** Pixels per em up to which the middle size is used. */
const MEDIUM_LETTER = 56
/** Side of the tile of film grain, in pixels. */
const GRAIN = 384
/** Vim shows these many `~` for rows the file does not have yet. */
const EMPTY_ROWS = 22
/** A row this far from the ones the camera looks at is entirely out of focus. */
const FOCUS_ROWS = 3.4
/** The word behind a line would make it harder to read, so it hangs this far below it. */
const GHOST_DROP = { narrow: 0.25, wide: 0.32 }
/** Rows whose sharp letters are prepared before the camera gets to them. */
const ROWS_AHEAD = 6

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
const css = ([r, g, b]: Rgb, alpha = 1) => `rgba(${r | 0},${g | 0},${b | 0},${alpha})`
/** What a new letter lights up in: its own colour under the lamp. */
const glowOf = (color: Rgb, lamp: Rgb) => css(blend(color, lamp, 0.55))
/** A letter in its own colour, and in the white it lands in. */
const letteringsOf = ({ ch, kind, sung }: Glyph): Lettering[] =>
  ch === " " ? [] : [COLOR[kind], WHITE].map((color) => [ch, fontOf(kind, sung), css(color)])
/** The letters of a row, and for a pause every digit it can count down with. */
const glyphsOf = ({ glyphs, countdown }: SceneLine): Glyph[] => {
  const digit = countdown && glyphs.find(({ kind }) => kind === "number")
  return digit ? [...glyphs, ...Array.from("0123456789", (ch) => ({ ...digit, ch }))] : glyphs
}
/** Everything these rows are drawn with: what is in the margin, and their letters. */
const letteringsIn = (lines: SceneLine[]): Lettering[] => [
  ...["~", ...lines.map((line) => String(line.number ?? ""))].map(
    (label): Lettering => [label, fontOf("punct", false), css(COLOR.punct)]
  ),
  ...lines.flatMap((line) => glyphsOf(line).flatMap(letteringsOf)),
]
const step = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
/** A fixed "random" number in 0..1. */
const noise = (seed: number) => {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return value - Math.floor(value)
}

export type Picture = {
  scene: Scene
  /** Seconds into the song. */
  time: number
  width: number
  height: number
  /** Canvas pixels per unit of width and height. */
  pixelRatio: number
  /** Colour of the one light in the scene, the caret. */
  lamp: Rgb
  /** The cover, for the terminal of a scene that has a place for it. */
  mosaic?: Mosaic | null
  calm?: boolean
  /** Where the camera's target is in the picture; lower than 0.5 leaves room at the bottom. */
  centreY?: number
}

/**
 * Letters are kept as pictures, so their fonts have to be there before the first one is drawn.
 * `text` is everything that will be written: web fonts come in parts, per alphabet.
 */
export async function loadCinematicFonts(text: string) {
  const fonts = [fontOf("ident", true), fontOf("ident", false), fontOf("comment", true), GHOST_FONT]
  await Promise.all(
    fonts.map((font) => document.fonts.load(font.replace("$", "64px"), text).catch(() => []))
  )
}

/** A picture on its way to the canvas. */
type Frame = Required<Omit<Picture, "mosaic">> & Pick<Picture, "mosaic"> & { camera: Camera; page: Projection }
/** A helper canvas. */
type Layer = CanvasRenderingContext2D
type Box = [left: number, top: number, right: number, bottom: number]

/** Lays a picture over all of another, however that was scaled for what was drawn before. */
const cover = (from: Layer, to: CanvasRenderingContext2D) => {
  to.setTransform(1, 0, 0, 1, 0, 0)
  to.drawImage(from.canvas, 0, 0, to.canvas.width, to.canvas.height)
}

/**
 * Paints one frame. Everything that covers the whole picture is painted small and blown up, which
 * blurs it as well (unlike `ctx.filter`, also in Safari); only the letters in focus need every
 * pixel. That is what makes it quick enough for a laptop without a real graphics card.
 */
export class CinematicPainter {
  private readonly layers = new Map<string, Layer>()
  /** The graphics card was taken away: every picture kept here comes back empty. */
  private isStale = false
  private readonly onLost = () => {
    this.isStale = true
  }
  /**
   * The same letters in three sizes, so that a picture is never shrunk to much less than half. The
   * browser's better scaling, which would do without, costs two thirds of the frames.
   */
  private readonly large = new LetterAtlas(this.onLost)
  private readonly medium = new LetterAtlas(this.onLost)
  private readonly small = new LetterAtlas(this.onLost)
  /** Where the last point given to `page.at` landed. */
  private readonly spot = new Float64Array(6)
  /** What the letters are prepared for, and the rows whose sharp ones are. */
  private prepared: { key: string; scene: Scene; from: number; to: number } | null = null
  private grainPattern: CanvasPattern | null = null

  paint(ctx: CanvasRenderingContext2D, picture: Picture) {
    // nothing would arrive, and what is made now could be lost as well (older Safari cannot tell)
    if (ctx.isContextLost?.()) return
    if (this.isStale) this.release()
    const { scene, time, width, height, pixelRatio, calm = false, centreY = 0.5 } = picture
    const view = { width, height }
    const camera = cameraAt(scene, view, time, calm)
    const frame: Frame = { ...picture, calm, centreY, camera, page: projection(camera, view, centreY) }
    // as large as the camera ever gets to see them, within reason
    const largest = Math.min(width, height) * pixelRatio * LARGEST_LETTER
    this.large.resize(Math.min(192, Math.max(96, Math.ceil(largest / 16) * 16)))
    this.medium.resize(MEDIUM_LETTER)
    this.small.resize(24)
    this.prepare(frame)

    const soft = this.layer("soft", width * pixelRatio * SOFT_SCALE, height * pixelRatio * SOFT_SCALE)
    const bloom = this.layer("bloom", width * pixelRatio * BLOOM_SCALE, height * pixelRatio * BLOOM_SCALE)
    this.paintRoom(soft, frame)
    this.paintGhosts(soft, frame)
    this.paintLines(frame, scene.lines, 0, { soft })

    ctx.save()
    ctx.imageSmoothingQuality = "low"
    cover(this.blurred(soft), ctx)
    this.paintStrip(ctx, frame)
    this.paintLines(frame, scene.lines, 0, { sharp: ctx, bloom })
    this.paintTerminal(frame, ctx, bloom)

    ctx.globalCompositeOperation = "lighter"
    cover(this.glow(bloom), ctx)
    this.paintDust(ctx, frame)
    ctx.globalCompositeOperation = "source-over"
    cover(this.corners(width, height), ctx)
    this.paintGrain(ctx, frame)
    ctx.restore()
  }

  /** Gives all memory back. Painting again simply starts over. */
  release() {
    for (const atlas of [this.large, this.medium, this.small]) atlas.clear()
    this.layers.forEach((layer) => freeCanvas(layer.canvas))
    this.layers.clear()
    this.prepared = null
    this.grainPattern = null
    this.isStale = false
  }

  /** Has every letter this frame and the next ones need drawn before any is used. */
  private prepare({ scene, lamp, width, height, pixelRatio, camera }: Frame) {
    const key = [css(lamp), width, height, pixelRatio].join()
    const isNew = this.prepared?.scene !== scene || this.prepared.key !== key
    if (isNew) {
      // out of focus any row can be in the picture; these are small enough to have the whole song
      const lines = [...scene.lines, ...scene.terminal]
      const glows = lines
        .flatMap(glyphsOf)
        .filter(({ ch }) => ch !== " ")
        .map(({ ch, kind, sung }): Lettering => [ch, fontOf(kind, sung), glowOf(COLOR[kind], lamp)])
      this.small.prepare([...letteringsIn(lines), ...glows])
    }

    const rows = scene.terminalTop + scene.terminal.length
    const row = (y: number) => Math.min(rows, Math.max(0, Math.floor(y / ROW_HEIGHT)))
    const first = row(camera.y - camera.focus - FOCUS_ROWS * ROW_HEIGHT)
    const last = row(camera.y + camera.focus + FOCUS_ROWS * ROW_HEIGHT)
    if (!isNew && this.prepared && first >= this.prepared.from && last <= this.prepared.to) return
    const to = Math.min(rows, last + ROWS_AHEAD)
    const letterings = letteringsIn([
      ...scene.lines.slice(first, to + 1),
      ...scene.terminal.slice(Math.max(0, first - scene.terminalTop), Math.max(0, to + 1 - scene.terminalTop)),
    ])
    const ghosts = scene.beats
      .filter((beat) => beat.ghost && row(beat.bottom) >= first && row(beat.top) <= to)
      .map((beat): Lettering => [beat.ghost, GHOST_FONT, css(lamp)])
    this.large.prepare(letterings)
    this.medium.prepare([...letterings, ...ghosts])
    this.prepared = { key, scene, from: first, to }
  }

  /** A clean canvas, reused from frame to frame. */
  private layer(name: string, width: number, height: number): Layer {
    let layer = this.layers.get(name)
    if (!layer) {
      const ctx = document.createElement("canvas").getContext("2d")
      if (!ctx) throw new Error("This browser cannot draw")
      layer = ctx
      layer.canvas.addEventListener("contextlost", this.onLost)
      this.layers.set(name, layer)
    }
    const w = Math.max(1, Math.round(width))
    const h = Math.max(1, Math.round(height))
    if (layer.canvas.width !== w || layer.canvas.height !== h) {
      layer.canvas.width = w
      layer.canvas.height = h
    } else {
      layer.setTransform(1, 0, 0, 1, 0, 0)
      layer.globalAlpha = 1
      layer.globalCompositeOperation = "source-over"
      layer.clearRect(0, 0, w, h)
    }
    layer.imageSmoothingQuality = "low"
    return layer
  }

  private resized(name: string, from: Layer, scale: number) {
    const to = this.layer(name, from.canvas.width * scale, from.canvas.height * scale)
    cover(from, to)
    return to
  }

  /** Down and up again, in steps so that no pixel blocks show. */
  private blurred(source: Layer) {
    const small = this.resized("soft-quarter", this.resized("soft-half", source, 1 / 2), 1 / 2)
    return this.resized("soft-up", small, 2)
  }

  /** A tight glow on the letters and a wide one around them. */
  private glow(source: Layer) {
    const tight = this.resized("glow", source, 1 / 2)
    const wide = this.resized("glow-wide", this.resized("glow-small", tight, 1 / 3), 1 / 2)
    tight.globalCompositeOperation = "lighter"
    cover(wide, tight)
    return tight
  }

  /** The dark room, lit by the caret. */
  private paintRoom(ctx: Layer, { width, lamp, time, camera, page }: Frame) {
    const { width: across, height: along } = ctx.canvas
    ctx.fillStyle = "#06070c"
    ctx.fillRect(0, 0, across, along)
    const pixels = across / width
    if (!page.at(camera.lampX, camera.lampY, 2, this.spot)) return
    const x = this.spot[4] * pixels
    const y = this.spot[5] * pixels
    const flicker = camera.light * (1 + Math.sin(time * 7.3) * 0.02 + Math.sin(time * 11.9) * 0.015)
    const light = ctx.createRadialGradient(x, y, 0, x, y, Math.max(across, along) * 0.72)
    light.addColorStop(0, css(lamp, 0.34 * flicker))
    light.addColorStop(0.16, css(lamp, 0.19 * flicker))
    light.addColorStop(0.42, css(lamp, 0.07 * flicker))
    light.addColorStop(0.72, css(lamp, 0.02 * flicker))
    light.addColorStop(1, css(lamp, 0))
    ctx.fillStyle = light
    ctx.fillRect(0, 0, across, along)
  }

  /** The word that matters most, far behind the page. */
  private paintGhosts(ctx: Layer, { scene, width, height, lamp, calm, camera, page }: Frame) {
    const pixels = ctx.canvas.width / width
    const narrow = isNarrow({ width, height })
    for (const [index, presence] of [
      [camera.beat, camera.arrival],
      [camera.beat - 1, 1 - camera.arrival],
    ]) {
      const beat = scene.beats[index]
      if (!beat?.ghost || presence <= 0) continue
      const [word, scale] = [this.medium.get(beat.ghost, GHOST_FONT, css(lamp)), restingScale(beat, { width, height }, calm)]
      const em = word.height / 1.5
      const depth = page.distance * 0.55
      // how wide the word is allowed to look, given that it hangs further away
      const size = Math.min((width * (narrow ? 0.8 : 0.86) * em) / (word.width - word.originX * 2), height * 0.42) * (1.55 / scale)
      // straight behind the line for a camera that stands where this shot has it; something this far
      // away hardly moves when the camera follows a long line
      const tilt = tiltOf(beat)
      const [yaw, pitch] = calm ? [0, 0] : [tilt.yaw, tilt.pitch].map((angle) => (angle * Math.PI) / 180)
      const middle = mix((beat.left + beat.right) / 2, camera.x, 0.96)
      const x = middle - depth * Math.tan(yaw)
      const below = (((narrow ? GHOST_DROP.narrow : GHOST_DROP.wide) - dropOf(beat, { width, height }, calm)) * height * 1.55) / scale
      const y = (beat.top + beat.bottom) / 2 + (depth * Math.tan(pitch)) / Math.cos(yaw) + below
      if (!page.at(x, y, depth, this.spot)) continue
      ctx.globalAlpha = 0.14 * presence
      this.stamp(ctx, pixels, word, size / em, word.width / 2)
    }
    ctx.globalAlpha = 1
  }

  /** The editor's highlight of the current line, which shows how the page is tilted. */
  private paintStrip(ctx: CanvasRenderingContext2D, { width, pixelRatio, lamp, scene, camera, page }: Frame) {
    if (scene.beats[camera.beat].kind === "outro") return
    const reach = (width / camera.scale) * 1.1
    const box: Box = [camera.x - reach, camera.y - camera.focus, camera.x + reach, camera.y + camera.focus]
    if (!this.trace(ctx, pixelRatio, page, box)) return
    ctx.fillStyle = css(lamp, 0.055 * camera.light)
    ctx.fill()
  }

  /**
   * The code. A row belongs to the blurred picture, the sharp one, or partly to both, by how far
   * it is from what the camera looks at; each call paints one of the two.
   */
  private paintLines(
    frame: Frame,
    lines: SceneLine[],
    firstRow: number,
    to: { soft: CanvasRenderingContext2D } | { sharp: CanvasRenderingContext2D; bloom: CanvasRenderingContext2D }
  ) {
    const { scene, time, width, height, pixelRatio, lamp, camera, page } = frame
    const isFile = lines === scene.lines
    const beat = scene.beats[camera.beat]
    const isSoft = "soft" in to
    const ctx = isSoft ? to.soft : to.sharp
    const pixels = isSoft ? pixelRatio * SOFT_SCALE : pixelRatio

    const letters = isSoft ? this.small : camera.scale * pixelRatio > MEDIUM_LETTER ? this.large : this.medium

    const write = (ch: string, font: string, x: number, y: number, depth: number, color: Rgb, alpha: number) => {
      if (alpha < 0.012 || !page.at(x, y, depth, this.spot)) return
      const [, , , , left, top] = this.spot
      const edge = camera.scale * 2
      if (left < -edge || left > width + edge || top < -edge || top > height + edge) return
      ctx.globalAlpha = Math.min(1, alpha)
      const sprite = letters.get(ch, font, css(color))
      this.stamp(ctx, pixels, sprite, 1.5 / sprite.height, sprite.originX)
    }

    /** Lights up the letter that was written last. */
    const glow = (ch: string, font: string, color: Rgb, strength: number) => {
      if (isSoft || strength < 0.02) return
      const sprite = this.small.get(ch, font, glowOf(color, lamp))
      to.bloom.globalAlpha = Math.min(1, strength)
      this.stamp(to.bloom, pixelRatio * BLOOM_SCALE, sprite, 1.5 / sprite.height, sprite.originX)
    }

    let written = 0
    while (written < lines.length && (lines[written].glyphs[0]?.at ?? -1) <= time) written += 1
    const rows = isFile ? Math.min(scene.terminalTop - 2, written + EMPTY_ROWS) : written
    let caret: { x: number; y: number; since: number } | null = null

    for (let row = 0; row < rows; row += 1) {
      const y = (firstRow + row + 0.5) * ROW_HEIGHT
      const away = Math.max(0, (Math.abs(y - camera.y) - camera.focus) / ROW_HEIGHT)
      const sharpness = 1 - step(0.7, FOCUS_ROWS, away)
      const share = isSoft ? 1 - sharpness : sharpness
      const isWritten = row < written
      if (share <= 0 && row !== written - 1) continue
      const light = (away === 0 ? 1 : 0.07 + 0.5 * Math.exp(-away * 0.42)) * share

      if (isFile) {
        const number = lines[row]?.number
        const label = isWritten ? (number == null ? "" : String(number)) : "~"
        const alpha = light * (away === 0 && isWritten ? 0.6 : 0.36)
        write(label, fontOf("punct", false), (-1.4 - label.length) * CHAR_WIDTH, y, 0, COLOR.punct, alpha)
      }
      if (!isWritten) continue

      const live = y > beat.top && y < beat.bottom
      for (const { ch, kind, sung, col, at, inPlace } of glyphsAt(lines[row], time)) {
        const age = time - at
        if (age < 0) break
        const x = col * CHAR_WIDTH
        caret = { x: x + CHAR_WIDTH * columnsOf(ch), y, since: age }
        if (ch === " ") continue
        const font = fontOf(kind, sung)
        const color = COLOR[kind]
        if (age > COOLING * 5) {
          write(ch, font, x, y, 0, color, light * (sung ? 1 : 0.5))
        } else {
          const fall = inPlace ? 0 : Math.pow(1 - Math.min(1, age / LANDING), 3)
          const heat = Math.exp(-age / COOLING) * (sung ? 1 : 0.45)
          const alpha = (inPlace ? 1 : Math.min(1, age / 0.07)) * light * (sung ? 1 : 0.5 + heat * 0.4)
          write(ch, font, x, y - fall * 0.12, -fall * 1.3, color, alpha)
          write(ch, font, x, y - fall * 0.12, -fall * 1.3, WHITE, alpha * heat * 0.92)
          if (!isSoft) glow(ch, font, color, light * heat * 0.95)
        }
        if (!isSoft && live && sung) glow(ch, font, color, light * 0.16)
      }
    }
    ctx.globalAlpha = 1

    if (isSoft || !caret || (isFile && beat.kind === "outro")) return
    to.bloom.globalAlpha = Math.min(1, camera.light)
    // steady while typing, blinking while it waits
    if (caret.since > 0.5 && Math.floor(caret.since * 1.9) % 2 === 0) return
    const box: Box = [caret.x + 0.06, caret.y - 0.56, caret.x + 0.2, caret.y + 0.56]
    if (this.trace(ctx, pixelRatio, page, box)) {
      ctx.fillStyle = css(blend(lamp, WHITE, 0.6))
      ctx.fill()
    }
    if (this.trace(to.bloom, pixelRatio * BLOOM_SCALE, page, box)) {
      to.bloom.fillStyle = css(lamp)
      to.bloom.fill()
    }
  }

  private paintTerminal(frame: Frame, ctx: CanvasRenderingContext2D, bloom: CanvasRenderingContext2D) {
    const { scene, pixelRatio, camera, page } = frame
    const beat = scene.beats[camera.beat]
    if (beat.kind !== "outro") return
    const shown = Math.min(1, camera.arrival * 1.6)
    ctx.globalAlpha = shown
    if (this.trace(ctx, pixelRatio, page, [beat.left, beat.top, beat.right, beat.bottom])) {
      ctx.fillStyle = "rgba(15,17,27,0.94)"
      ctx.fill()
      ctx.strokeStyle = "rgba(255,255,255,0.12)"
      ctx.lineWidth = pixelRatio
      ctx.stroke()
    }
    for (const [index, color] of ["#ff5f57", "#febc2e", "#28c840"].entries()) {
      if (!page.at(beat.left + 1.1 + index * 0.95, beat.top + 1.05, 0, this.spot)) continue
      this.place(ctx, pixelRatio, 1)
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(0, 0, 0.27, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    this.paintArt(frame, ctx, bloom)
    this.paintLines(frame, scene.terminal, scene.terminalTop, { sharp: ctx, bloom })
  }

  /** The cover, printed square by square from the top; each lights up as it appears. */
  private paintArt(
    { scene: { art }, mosaic, time, pixelRatio, page }: Frame,
    ctx: CanvasRenderingContext2D,
    bloom: CanvasRenderingContext2D
  ) {
    if (!art || !mosaic || time < art.from) return
    const side = art.size / MOSAIC_SIDE
    // a little space between them, which also hides that they do not meet exactly
    const shown = side * 0.9
    const wait = (art.to - art.from) / (MOSAIC_SIDE + 3)
    mosaic.forEach((color, index) => {
      const [column, row] = [index % MOSAIC_SIDE, Math.floor(index / MOSAIC_SIDE)]
      const age = time - art.from - (row + noise(index) * 3) * wait
      if (age < 0 || !page.at(art.left + (column + 0.5) * side, art.top + (row + 0.5) * side, 0, this.spot)) return
      const heat = Math.exp(-age / 0.16)
      const fill = css(blend(color, WHITE, heat * 0.75))
      this.place(ctx, pixelRatio, 1)
      ctx.fillStyle = fill
      ctx.fillRect(-shown / 2, -shown / 2, shown, shown)
      this.place(bloom, pixelRatio * BLOOM_SCALE, 1)
      bloom.globalAlpha = 0.16 + heat * 0.5
      bloom.fillStyle = fill
      bloom.fillRect(-side / 2, -side / 2, side, side)
    })
    bloom.globalAlpha = 1
  }

  /** Specks in the light, closer and further than the page. */
  private paintDust(ctx: CanvasRenderingContext2D, { width, height, pixelRatio, time, calm, camera }: Frame) {
    const mote = this.mote()
    const drift = calm ? 0 : time
    const wrap = (value: number) => value - Math.floor(value)
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
    for (let index = 0; index < DUST; index += 1) {
      const near = noise(index + 3.7)
      const parallax = 0.25 + near * near * 1.6
      const x = wrap(noise(index) - (camera.x * camera.scale * parallax) / width + drift * (0.004 + near * 0.006))
      const y = wrap(noise(index + 91) - (camera.y * camera.scale * parallax) / height - drift * 0.007)
      const size = Math.min(width, height) * (0.004 + Math.pow(near, 5) * 0.075)
      // they fade out before they would jump to the other side
      const edge = step(0, 0.08, x) * step(0, 0.08, 1 - x) * step(0, 0.08, y) * step(0, 0.08, 1 - y)
      const pulse = 0.55 + 0.45 * Math.sin(drift * (0.3 + noise(index + 7) * 0.5) + index)
      ctx.globalAlpha = edge * pulse * mix(0.4, 0.1, near)
      ctx.drawImage(mote, x * width - size, y * height - size, size * 2, size * 2)
    }
    ctx.globalAlpha = 1
  }

  /** Film grain, which also hides the bands a dark gradient gets in a video. */
  private paintGrain(ctx: CanvasRenderingContext2D, { width, height, pixelRatio, time, calm }: Frame) {
    // kept, because every pattern holds a copy of the tile until the browser cleans up
    const pattern = (this.grainPattern ??= ctx.createPattern(this.grain(), "repeat"))
    if (!pattern) return
    const tick = calm ? 0 : Math.floor(time * 24)
    const left = Math.floor(noise(tick) * GRAIN)
    const top = Math.floor(noise(tick + 0.5) * GRAIN)
    ctx.setTransform(1, 0, 0, 1, -left, -top)
    ctx.fillStyle = pattern
    ctx.fillRect(left, top, width * pixelRatio, height * pixelRatio)
  }

  /** Makes a small picture once and keeps it. */
  private once(name: string, width: number, height: number, draw: (ctx: Layer) => void) {
    const kept = this.layers.get(name)
    if (kept && kept.canvas.width === width && kept.canvas.height === height) return kept
    const layer = this.layer(name, width, height)
    draw(layer)
    return layer
  }

  private corners(width: number, height: number) {
    const w = 192
    const h = Math.max(1, Math.round((192 * height) / width))
    return this.once("corners", w, h, (ctx) => {
      const size = Math.hypot(w, h) / 2
      const shade = ctx.createRadialGradient(w / 2, h / 2, size * 0.45, w / 2, h / 2, size * 1.02)
      shade.addColorStop(0, "rgba(0,0,0,0)")
      shade.addColorStop(1, "rgba(0,0,0,0.62)")
      ctx.fillStyle = shade
      ctx.fillRect(0, 0, w, h)
    })
  }

  private mote() {
    return this.once("mote", 64, 64, (ctx) => {
      const disc = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
      disc.addColorStop(0, "rgba(255,240,222,0.9)")
      disc.addColorStop(0.55, "rgba(255,232,208,0.55)")
      disc.addColorStop(1, "rgba(255,226,200,0)")
      ctx.fillStyle = disc
      ctx.fillRect(0, 0, 64, 64)
    }).canvas
  }

  private grain() {
    return this.once("grain", GRAIN, GRAIN, (ctx) => {
      const image = ctx.createImageData(GRAIN, GRAIN)
      for (let index = 0; index < image.data.length; index += 4) {
        const value = noise(index * 0.37) - 0.5
        image.data.fill(value > 0 ? 255 : 0, index, index + 3)
        image.data[index + 3] = Math.abs(value) * 22
      }
      ctx.putImageData(image, 0, 0)
    }).canvas
  }

  /** Moves the pen to the last spot, slanted like the page is there. `unit` is an em in its units. */
  private place(ctx: CanvasRenderingContext2D, pixels: number, unit: number) {
    const [a, b, c, d, x, y] = this.spot
    const k = pixels * unit
    ctx.setTransform(a * k, b * k, c * k, d * k, x * pixels, y * pixels)
  }

  /** Puts a letter at the last spot, with the point `anchor` pixels from its left edge there. */
  private stamp(ctx: CanvasRenderingContext2D, pixels: number, sprite: Sprite, unit: number, anchor: number) {
    const { page, x, y, width, height, originY } = sprite
    this.place(ctx, pixels, unit)
    ctx.drawImage(page, x, y, width, height, -anchor, -originY, width, height)
  }

  /** A rectangle on the page as a path. False when one of its corners is behind the camera. */
  private trace(ctx: CanvasRenderingContext2D, pixels: number, page: Projection, [left, top, right, bottom]: Box) {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.beginPath()
    for (const [x, y] of [
      [left, top],
      [right, top],
      [right, bottom],
      [left, bottom],
    ]) {
      if (!page.at(x, y, 0, this.spot)) return false
      ctx.lineTo(this.spot[4] * pixels, this.spot[5] * pixels)
    }
    ctx.closePath()
    return true
  }

}
