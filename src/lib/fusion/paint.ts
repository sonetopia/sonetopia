import { freeCanvas } from "@/lib/cinematic/letter-atlas"
import type { Rgb } from "@/lib/cinematic/paint"
import { Brush, type Measure } from "@/lib/fusion/brush"
import { invert, lookThrough, multiply, regionOf, viewOf, type Matrix, type Rect } from "@/lib/fusion/camera"
import type { Film } from "@/lib/fusion/film"
import { Lens } from "@/lib/fusion/lens"
import { Stage } from "@/lib/fusion/stage"

export type Picture = {
  film: Film
  /** Seconds into the song. */
  time: number
  width: number
  height: number
  /** Canvas pixels per unit of width and height. */
  pixelRatio: number
  cover: HTMLImageElement | null
  tint: Rgb
  calm?: boolean
  centreY?: number
}

/** The faces of the apps that a device may not have itself. */
const FONT_SHEET =
  "https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,500;0,700;1,500&family=Google+Sans:wght@400;500;700&family=Inter:wght@400;600&family=Playfair+Display:ital,wght@0,500;0,700;1,500&family=Plus+Jakarta+Sans:ital,wght@0,500;0,700;1,500&family=UnifrakturMaguntia&display=swap"
const FACES = [
  ...["EB Garamond", "Playfair Display", "Plus Jakarta Sans"].flatMap((face) => [
    `500 40px "${face}"`,
    `700 40px "${face}"`,
    `italic 500 40px "${face}"`,
  ]),
  "400 40px UnifrakturMaguntia",
  '400 40px "Google Sans"',
  '500 40px "Google Sans"',
  '700 40px "Google Sans"',
  "400 40px Inter",
  "600 40px Inter",
]
/** A slow connection gets the device's own letters instead of no film. */
const FONT_PATIENCE = 6000

let sheet: Promise<void> | null = null
/** Only this theme needs them, so they are not in the page itself. */
function loadSheet() {
  sheet ??= new Promise<void>((resolve) => {
    const link = document.createElement("link")
    link.rel = "stylesheet"
    link.href = FONT_SHEET
    link.onload = () => resolve()
    link.onerror = () => {
      link.remove()
      sheet = null
      resolve()
    }
    document.head.appendChild(link)
  })
  return sheet
}

/** `text` is everything that will be written: web fonts come in parts, per alphabet. */
export async function loadFusionFonts(text: string) {
  const all = loadSheet().then(() =>
    // the letters that the apps themselves are written in are always needed
    Promise.all(FACES.map((font) => document.fonts.load(font, `${text} Aa0`).catch(() => [])))
  )
  await Promise.race([all, new Promise((resolve) => setTimeout(resolve, FONT_PATIENCE))])
}

/**
 * Seconds the shutter is open. On the way to another scene that is longer than a real one, for the
 * look of motion design; within a scene there are words to read.
 */
const SHUTTER = 0.014
const CUT_SHUTTER = 0.034
/** The page is drawn a little larger than the picture, for the side that a tilt brings closer. */
const PAGE_SCALE = 1.25
const MAX_PAGE_PIXELS = 4_200_000
/**
 * The scale of the page only changes in steps of this factor. A browser draws every letter anew for
 * each scale it is asked for, which takes ten times as long as using one it has; under a camera that
 * never stands still that would be every frame. On the way to another scene nobody can tell.
 */
const SCALE_STEP = 1.1
const CUT_SCALE_STEP = 1.3
/** Milliseconds between two tries to get back a lens that was taken away. */
const LENS_PATIENCE = 1000

export class FusionPainter {
  private page: CanvasRenderingContext2D | null = null
  private lens: Lens | null = null
  /** When to ask for a lens again after not getting one; never on a device that has not had one. */
  private askAgainAt = 0
  private stage: { stage: Stage; key: string; film: Film; cover: HTMLImageElement | null } | null = null
  private readonly widths = new Map<string, number>()

  paint(ctx: CanvasRenderingContext2D, picture: Picture) {
    const { time, width, height, pixelRatio, centreY = 0.5 } = picture
    const lens = picture.calm ? null : this.lensOf()
    const calm = lens === null
    const stage = this.stageOf(picture, calm)
    const { act, pose, since, isCutting } = stage.cameraAt(time)

    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.textBaseline = "alphabetic"
    if (!lens) {
      const view = viewOf(pose, { width, height }, centreY)
      const scale = (width * pixelRatio) / view.w
      ctx.setTransform(scale, 0, 0, scale, -view.x * scale, -view.y * scale)
      stage.paint(new Brush(ctx, view, scale), act, time)
      ctx.restore()
      return
    }

    // the picture while the shutter was open, as long as the camera has been on this plane
    const shutter = isCutting ? CUT_SHUTTER : SHUTTER
    const poses = [shutter, shutter / 2, 0].map((ago) => {
      const then = stage.cameraAt(Math.max(time - ago, Math.min(time, since)))
      return then.act === act ? then.pose : pose
    })
    const looks = poses.map((each) => invert(lookThrough(each, { width, height }, centreY)))
    const region = regionOf(looks)
    const page = this.pageOf(width * pixelRatio, height * pixelRatio)
    const { drawn, scale } = pageRegion(region, page.canvas, isCutting ? CUT_SCALE_STEP : SCALE_STEP)
    page.setTransform(scale, 0, 0, scale, -drawn.x * scale, -drawn.y * scale)
    stage.paint(new Brush(page, drawn, scale), act, time)

    const toPage = pageFrom(drawn)
    const [w, h] = [Math.round(width * pixelRatio), Math.round(height * pixelRatio)]
    lens.draw(page.canvas, w, h, looks.map((look) => multiply(toPage, look)), centreY)
    ctx.drawImage(lens.canvas, 0, 0, w, h)
    ctx.restore()
  }

  /** Gives all memory back. Painting again simply starts over. */
  release() {
    this.lens?.release()
    this.lens = null
    if (this.page) freeCanvas(this.page.canvas)
    this.page = null
    this.stage = null
    this.widths.clear()
  }

  private lensOf() {
    const hadOne = this.lens !== null || this.askAgainAt > 0
    if (this.lens?.isLost) {
      this.lens.release()
      this.lens = null
    }
    if (this.lens || performance.now() < this.askAgainAt) return this.lens
    this.lens = Lens.create()
    // a graphics card that is only just starting again has none to give yet
    if (!this.lens) this.askAgainAt = hadOne ? performance.now() + LENS_PATIENCE : Infinity
    return this.lens
  }

  private pageOf(width: number, height: number) {
    this.page ??= document.createElement("canvas").getContext("2d", { alpha: false })
    if (!this.page) throw new Error("This browser cannot draw")
    const { canvas } = this.page
    const scale = Math.min(PAGE_SCALE, Math.sqrt(MAX_PAGE_PIXELS / Math.max(1, width * height)))
    const [w, h] = [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))]
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    this.page.textBaseline = "alphabetic"
    return this.page
  }

  /** Everything is put in its place once per film and size. */
  private stageOf({ film, width, height, cover, tint, centreY = 0.5 }: Picture, calm: boolean) {
    const key = [width, height, centreY, calm, ...tint].join()
    if (this.stage?.film === film && this.stage.key === key && this.stage.cover === cover) return this.stage.stage
    const { title, artist, duration, shape } = film
    const stage = new Stage(
      film,
      { title, artist, duration, shape, cover, tint },
      { width, height, centreY, calm },
      this.measure
    )
    this.stage = { stage, key, film, cover }
    return stage
  }

  private readonly measure: Measure = (text, font, size) => {
    const key = `${font}|${text}`
    let width = this.widths.get(key)
    if (width === undefined) {
      const page = this.page ?? this.pageOf(1, 1)
      page.font = font.replace("$", "100px")
      width = page.measureText(text).width / 100
      this.widths.set(key, width)
    }
    return width * size
  }
}

/** The part of the plane to draw on a page so that `region` is on it, at one of the allowed scales. */
export function pageRegion(region: Rect, page: { width: number; height: number }, step: number) {
  const largest = Math.min(page.width / region.w, page.height / region.h)
  const scale = step ** Math.floor(Math.log(largest) / Math.log(step))
  const [w, h] = [page.width / scale, page.height / scale]
  // by whole pixels, so that a letter also looks the same after the camera has moved
  const start = (from: number, spare: number) => Math.floor((from - spare / 2) * scale) / scale
  return { drawn: { x: start(region.x, w - region.w), y: start(region.y, h - region.h), w, h }, scale }
}

/** Takes a point of the plane to the page that has `region` drawn on it, counted from 0 to 1. */
const pageFrom = ({ x, y, w, h }: Rect): Matrix => [1 / w, 0, -x / w, 0, 1 / h, -y / h, 0, 0, 1]
