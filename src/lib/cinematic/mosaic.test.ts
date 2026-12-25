import { describe, expect, it } from "vitest"
import { mosaicFrom, mosaicOf } from "@/lib/cinematic/mosaic"

/** A picture four pixels wide and high, from the colour of each of its quarters. */
const picture = (...quarters: number[][]) =>
  Array.from({ length: 16 }, (_, index) => {
    const [x, y] = [index % 4, Math.floor(index / 4)]
    return quarters[(y < 2 ? 0 : 2) + (x < 2 ? 0 : 1)]
  }).flat()

describe("mosaicFrom", () => {
  it("has a square for every part of the picture, row by row", () => {
    const pixels = picture([255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], [9, 9, 9, 255])
    expect(mosaicFrom(pixels, 2, 2)).toEqual([[255, 0, 0], [0, 255, 0], [0, 0, 255], [9, 9, 9]])
  })

  it("averages the pixels of a square", () => {
    const pixels = picture([200, 0, 0, 255], [0, 100, 0, 255], [0, 0, 40, 255], [0, 0, 0, 255])
    expect(mosaicFrom(pixels, 1, 4)).toEqual([[50, 25, 10]])
  })

  it("darkens what is see-through", () => {
    const clear = [255, 255, 255, 0]
    const half = [200, 200, 200, 127.5]
    expect(mosaicFrom(picture(clear, half, clear, half), 2, 2)).toEqual([[0, 0, 0], [100, 100, 100], [0, 0, 0], [100, 100, 100]])
  })
})

describe("mosaicOf", () => {
  it("is nothing without a cover", () => {
    expect(mosaicOf(null)).toBeNull()
  })
})
