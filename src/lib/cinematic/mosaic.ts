import type { Rgb } from "@/lib/cinematic/paint"
import { freeCanvas } from "@/lib/cinematic/letter-atlas"

/** Squares along each side of the cover in the terminal: few enough to see that they are squares. */
export const MOSAIC_SIDE = 22
/** Pixels of the shrunken cover that are averaged for each side of a square. */
const SAMPLES = 6

/** The cover as coloured squares, row by row. */
export type Mosaic = readonly Rgb[]

/** Averages RGBA pixels, `side * samples` along each side, into `side` by `side` squares. */
export function mosaicFrom(pixels: ArrayLike<number>, side: number, samples: number): Rgb[] {
  const across = side * samples
  return Array.from({ length: side * side }, (_, square): Rgb => {
    const left = (square % side) * samples
    const top = Math.floor(square / side) * samples
    const sum = [0, 0, 0]
    for (let y = top; y < top + samples; y += 1) {
      for (let x = left; x < left + samples; x += 1) {
        const index = (y * across + x) * 4
        // what is see-through lets the dark terminal through
        const alpha = pixels[index + 3] / 255
        for (let channel = 0; channel < 3; channel += 1) sum[channel] += pixels[index + channel] * alpha
      }
    }
    return sum.map((value) => Math.round(value / (samples * samples))) as Rgb
  })
}

function read(cover: HTMLImageElement): Mosaic | null {
  const { naturalWidth: width, naturalHeight: height } = cover
  const across = MOSAIC_SIDE * SAMPLES
  const canvas = document.createElement("canvas")
  canvas.width = across
  canvas.height = across
  const ctx = canvas.getContext("2d", { willReadFrequently: true })
  if (!ctx || !width || !height) return null
  try {
    // the middle of a cover that is not square, like everywhere else in the app
    const side = Math.min(width, height)
    ctx.imageSmoothingQuality = "high"
    ctx.drawImage(cover, (width - side) / 2, (height - side) / 2, side, side, 0, 0, across, across)
    return mosaicFrom(ctx.getImageData(0, 0, across, across).data, MOSAIC_SIDE, SAMPLES)
  } catch {
    // from another site, which does not let its pixels be read
    return null
  } finally {
    freeCanvas(canvas)
  }
}

const mosaics = new WeakMap<HTMLImageElement, Mosaic | null>()

/** The mosaic of a cover that has been loaded, worked out once. Null when there is none to show. */
export function mosaicOf(cover: HTMLImageElement | null): Mosaic | null {
  if (!cover) return null
  let mosaic = mosaics.get(cover)
  if (mosaic === undefined) {
    mosaic = read(cover)
    mosaics.set(cover, mosaic)
  }
  return mosaic
}
