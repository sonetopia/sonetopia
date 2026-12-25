import type { AnimatedThemeId } from "@/lib/animated-lyrics"
import type { Clip } from "@/lib/cinematic/scene"
import type { LyricLine } from "@/lib/lyrics"

// 9:16. The themes draw on this 720×1280 grid whatever the export size is; `drawFrame` scales it.
export const FRAME_WIDTH = 720
export const FRAME_HEIGHT = 1280

/** Export sizes. A bigger one is sharper but takes longer to encode and makes a bigger file. */
export const RESOLUTIONS = [
  { id: "1080p", label: "1080p", width: 1080, height: 1920, bitrate: 8_000_000 },
  { id: "720p", label: "720p", width: 720, height: 1280, bitrate: 5_000_000 },
  { id: "480p", label: "480p", width: 480, height: 854, bitrate: 2_500_000 },
] as const
export type ResolutionId = (typeof RESOLUTIONS)[number]["id"]

/**
 * Instagram and TikTok cover roughly the top 14% and the bottom 20% of a story with their own
 * buttons and captions. Everything that matters stays between these two lines.
 */
export const SAFE_TOP = 180
export const SAFE_BOTTOM = 1024

export const DOODLE = '"Shantell Sans", "Segoe Print", cursive'
export const SANS = '"Geist Variable", system-ui, sans-serif'
export const MONO = '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Consolas, monospace'
export const VT = '"VT323", ui-monospace, monospace'

export type FrameAssets = {
  art: HTMLImageElement | null
  logo: HTMLImageElement | null
  cover: HTMLImageElement | null
}

export type FrameInput = {
  theme: AnimatedThemeId
  lines: LyricLine[]
  /** Seconds into the song. */
  time: number
  /** Length of the whole song, in seconds. */
  duration: number
  title: string
  artist: string
  /** The part of the song the video is made of, for a theme that closes it. */
  clip?: Clip
  /** Which of its films a theme shows that has a different one every time. */
  seed?: number
  /** The app is in dark mode: themes that follow the app's light/dark colours use their dark set. */
  dark: boolean
  assets: FrameAssets
}

/** Resolves to null instead of failing, so a missing picture never blocks an export. */
export function loadImage(src: string | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null)
  return new Promise((resolve) => {
    const image = new Image()
    // a cross-origin image without CORS would taint the canvas and break exporting
    if (!src.startsWith("blob:") && !src.startsWith("data:")) image.crossOrigin = "anonymous"
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })
}

export function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text
  let out = text
  while (out && ctx.measureText(`${out}…`).width > maxWidth) out = out.slice(0, -1)
  return `${out.trimEnd()}…`
}

export function drawLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  centerY: number,
  lineHeight: number
) {
  const first = centerY - ((lines.length - 1) * lineHeight) / 2
  lines.forEach((line, i) => ctx.fillText(line, FRAME_WIDTH / 2, first + i * lineHeight))
}

/** `m:ss`, so the canvas does not need the React-heavy library module. */
export function clock(seconds: number) {
  const total = Math.max(0, Math.floor(seconds))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`
}

/** Groups word indexes into lines no wider than `maxWidth`. A word never breaks apart. */
export function layoutWords(
  measure: (text: string) => number,
  words: string[],
  maxWidth: number
): number[][] {
  const rows: number[][] = []
  let row: number[] = []
  let width = 0
  words.forEach((word, index) => {
    const wordWidth = measure(word)
    const gap = row.length ? measure(" ") : 0
    if (row.length && width + gap + wordWidth > maxWidth) {
      rows.push(row)
      row = []
      width = 0
    }
    width += (row.length ? gap : 0) + wordWidth
    row.push(index)
  })
  if (row.length) rows.push(row)
  return rows
}

const blurred = new WeakMap<HTMLImageElement, HTMLCanvasElement>()

/**
 * A cover shrunk to a few dozen pixels. Drawn big again it is a soft blur, which, unlike
 * `ctx.filter`, also works in Safari.
 */
export function blurredCover(image: HTMLImageElement) {
  const cached = blurred.get(image)
  if (cached) return cached
  const small = document.createElement("canvas")
  small.width = 36
  small.height = 64
  const ctx = small.getContext("2d")
  if (ctx) {
    ctx.imageSmoothingQuality = "high"
    const { naturalWidth: w, naturalHeight: h } = image
    const side = Math.min(w, h)
    ctx.drawImage(image, (w - side) / 2, (h - side) / 2, side, side, -14, 0, 64, 64)
  }
  blurred.set(image, small)
  return small
}

const tinted = new Map<string, HTMLCanvasElement>()

/**
 * The logo in one flat colour, for dark backgrounds or ghosted watermarks. Cached per colour and
 * size, because a frame is drawn thirty times a second.
 */
function tintedLogo(image: HTMLImageElement, color: string, size: number) {
  const key = `${image.src}|${color}|${size}`
  const cached = tinted.get(key)
  if (cached) return cached
  const canvas = document.createElement("canvas")
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext("2d")
  if (ctx) {
    ctx.drawImage(image, 0, 0, size, size)
    ctx.globalCompositeOperation = "source-in"
    ctx.fillStyle = color
    ctx.fillRect(0, 0, size, size)
  }
  tinted.set(key, canvas)
  return canvas
}

/** Draws the Sonetopia mark. Without a colour it keeps its own orange. */
export function drawLogo(
  ctx: CanvasRenderingContext2D,
  logo: HTMLImageElement | null,
  x: number,
  y: number,
  size: number,
  color?: string
) {
  if (!logo) return
  // cached at twice the size and scaled down, so edges stay crisp
  if (color) ctx.drawImage(tintedLogo(logo, color, Math.round(size * 2)), x, y, size, size)
  else ctx.drawImage(logo, x, y, size, size)
}

/** Letter-spaced text where the browser supports it; plain otherwise. */
export function setTracking(ctx: CanvasRenderingContext2D, pixels: number) {
  if ("letterSpacing" in ctx) {
    ;(ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${pixels}px`
  }
}
