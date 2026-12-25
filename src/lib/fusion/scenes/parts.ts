import type { Brush, Measure } from "@/lib/fusion/brush"
import { googleG } from "@/lib/fusion/brands"
import { between, settle, type Rect } from "@/lib/fusion/camera"
import type { Act, FilmLine, Word } from "@/lib/fusion/film"
import { pick } from "@/lib/fusion/random"
import { shorten } from "@/lib/fusion/scenes/scene"

/** What several apps have in common: the bars around them, and how things come up. */

export const GOOGLE_FACE = '"Google Sans", "Product Sans", Roboto, Arial, sans-serif'

/** Seconds as on a clock. The clocks in the scenes show the time in the song. */
export function clock(time: number) {
  const seconds = Math.max(0, Math.floor(time))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

/** Height of the bar with the clock on a phone. */
export const PHONE_BAR = 62

export function paintPhoneBar(brush: Brush, width: number, time: number, ink: string, font = `700 $ ${GOOGLE_FACE}`) {
  if (!brush.sees(0, 0, width, PHONE_BAR)) return
  brush.text(clock(time), 44, 44, font, 29, ink)
  for (let bar = 0; bar < 4; bar += 1) brush.box(width - 176 + bar * 11, 38 - bar * 6, 7.5, 9 + bar * 6, ink, 2)
  brush.frame(width - 112, 21, 54, 27, ink, 2.6, 8)
  brush.box(width - 107, 26, 36, 17, ink, 4)
}

/** Height of the tabs and the address of a browser. */
export const BROWSER_BAR = 98

type BrowserColors = { strip: string; bar: string; pill: string; text: string; faint: string; edge: string }
type Page = {
  tab: string
  url: string
  /** The site's own icon; Google's if there is none. */
  icon?: (brush: Brush, x: number, y: number, size: number) => void
  cover: HTMLImageElement | null
}

export function paintBrowser(brush: Brush, measure: Measure, width: number, colors: BrowserColors, page: Page) {
  if (!brush.sees(0, 0, width, BROWSER_BAR)) return
  const face = `400 $ ${GOOGLE_FACE}`
  brush.box(0, 0, width, 46, colors.strip, [12, 12, 0, 0])
  brush.box(14, 8, 270, 40, colors.bar, [12, 12, 0, 0])
  ;(page.icon ?? googleG)(brush, 28, 18, 20)
  brush.text(shorten(measure, page.tab, face, 16, 180), 58, 34, face, 16, colors.text)
  brush.line([[258, 23], [268, 33]], colors.faint, 1.8)
  brush.line([[268, 23], [258, 33]], colors.faint, 1.8)
  brush.line([[304, 28], [318, 28]], colors.faint, 2)
  brush.line([[311, 21], [311, 35]], colors.faint, 2)
  const right = width - 28
  brush.line([[right - 6, 17], [right + 6, 29]], colors.faint, 1.6)
  brush.line([[right + 6, 17], [right - 6, 29]], colors.faint, 1.6)
  brush.frame(right - 54, 17, 12, 12, colors.faint, 1.6)
  brush.line([[right - 102, 23], [right - 90, 23]], colors.faint, 1.6)
  brush.box(0, 46, width, 52, colors.bar)
  brush.line([[34, 64], [26, 72], [34, 80]], colors.faint, 2.4)
  brush.line([[26, 72], [42, 72]], colors.faint, 2.4)
  brush.line([[74, 64], [82, 72], [74, 80]], colors.edge, 2.4)
  brush.line([[66, 72], [82, 72]], colors.edge, 2.4)
  brush.ring(118, 72, 8, colors.faint, 2.4, 0.4, Math.PI * 1.8)
  brush.box(146, 54, width - 270, 36, colors.pill, 18)
  brush.text(shorten(measure, page.url, face, 18, width - 380), 172, 78, face, 18, colors.text)
  if (page.cover) brush.image(page.cover, { x: width - 104, y: 56, w: 32, h: 32 }, 16)
  for (const dot of [-7, 0, 7]) brush.circle(width - 34, 72 + dot, 2.2, colors.faint)
}

/** What is behind an app: light around its middle that fades towards the edges. */
export function paintDesk(brush: Brush, width: number, height: number, [near, half, far]: readonly [string, string, string]) {
  const sky = brush.ctx.createRadialGradient(width / 2, height * 0.6, 0, width / 2, height * 0.6, Math.max(width, height))
  sky.addColorStop(0, near)
  sky.addColorStop(0.35, half)
  sky.addColorStop(1, far)
  brush.flood(sky)
}

/** The picture of the next scene pops up just before the camera dives into it. */
export function comingUp(act: Act, picture: Rect, time: number): { box: Rect; there: number } | null {
  const pop = settle(between(act.leaves - 0.3, act.leaves + 0.05, time))
  if (pop <= 0) return null
  const w = picture.w * (0.7 + 0.3 * pop)
  const h = picture.h * (0.7 + 0.3 * pop)
  return { box: { x: picture.x + (picture.w - w) / 2, y: picture.y + (picture.h - h) / 2, w, h }, there: Math.min(1, pop * 2) }
}

/** The word that carries a line: a long one, so not "the" or "yang". -1 if there is none. */
export function keyWord(line: FilmLine, random: () => number) {
  const long = line.words
    .map((word, index) => ({ index, length: word.text.length }))
    .filter(({ length }) => length >= 4)
    .sort((a, b) => b.length - a.length)
  return long.length > 0 ? pick(random, long.slice(0, 2)).index : -1
}

/** The size at which even the longest of some words fits in a width. */
export function fitSize(measure: Measure, words: readonly Word[], font: string, size: number, width: number) {
  const longest = Math.max(0, ...words.map((word) => measure(word.text, font, 100) / 100))
  return longest * size > width ? width / longest : size
}
