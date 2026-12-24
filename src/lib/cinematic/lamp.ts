import type { Rgb } from "@/lib/cinematic/paint"
import { cardColors, contrastWithWhite, samplePixels } from "@/lib/lyric-card"

/** The least light a lamp has to give, as contrast of white on it; a deep blue would hardly show. */
const MAX_CONTRAST = 3.2

/** The cover's main colour as light: the same hue, at full brightness. Orange without a cover. */
export function lampColor(pixels: ArrayLike<number>): Rgb {
  const [color] = cardColors(pixels)
  const channels = [1, 3, 5].map((index) => parseInt(color.slice(index, index + 2), 16))
  const max = Math.max(...channels)
  // a black cover gets a white lamp
  const full = channels.map((value) => (max === 0 ? 255 : (value / max) * 255))
  const paler = (white: number) => full.map((value) => value + (255 - value) * white) as Rgb
  let white = 0.18
  while (white < 0.7 && contrastWithWhite(paler(white)) > MAX_CONTRAST) white += 0.04
  return paler(white)
}

const lamps = new WeakMap<HTMLImageElement, Rgb>()

/** The lamp for a cover that has been loaded, worked out once. */
export function lampOf(cover: HTMLImageElement | null): Rgb {
  if (!cover) return lampColor([])
  const known = lamps.get(cover)
  if (known) return known
  const lamp = lampColor(samplePixels(cover))
  lamps.set(cover, lamp)
  return lamp
}
