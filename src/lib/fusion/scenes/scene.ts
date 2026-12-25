import type { Rgb } from "@/lib/cinematic/paint"
import type { Rect } from "@/lib/fusion/camera"
import type { Brush, Measure } from "@/lib/fusion/brush"
import type { Act, Shape } from "@/lib/fusion/film"

export type Song = {
  title: string
  artist: string
  duration: number
  cover: HTMLImageElement | null
  /** The cover's main colour, as light. */
  tint: Rgb
  shape: Shape
}

/** An act with everything in its place, ready to be filmed. */
export type SceneSet = {
  /** All there is of the app, for a camera that stands back. */
  frame: Rect
  /** What each line takes up, for a camera that comes to read it. */
  lines: Rect[]
  /** The fewest units the camera shows across: closer, the letters would be too big. */
  closest: number
  /** Where the neighbour goes that is a picture in this scene. */
  picture: Rect | null
  /** `showPicture` draws the neighbour, once there is something to see of it. */
  paint: (brush: Brush, time: number, showPicture: (box: Rect, radius: number) => void) => void
}

export type BuildScene = (act: Act, song: Song, measure: Measure) => SceneSet

export const SANS_UI = '"Segoe UI", system-ui, sans-serif'

export const boundsOf = (rects: readonly Rect[]): Rect => {
  const x = Math.min(...rects.map((rect) => rect.x))
  const y = Math.min(...rects.map((rect) => rect.y))
  return {
    x,
    y,
    w: Math.max(...rects.map((rect) => rect.x + rect.w)) - x,
    h: Math.max(...rects.map((rect) => rect.y + rect.h)) - y,
  }
}

export const css = ([r, g, b]: Rgb, alpha = 1) => `rgba(${r | 0},${g | 0},${b | 0},${alpha})`

/** Cuts a text to a width, with dots for what is gone. */
export function shorten(measure: Measure, text: string, font: string, size: number, width: number) {
  if (measure(text, font, size) <= width) return text
  let out = text
  while (out && measure(`${out}…`, font, size) > width) out = out.slice(0, -1)
  return `${out.trimEnd()}…`
}
