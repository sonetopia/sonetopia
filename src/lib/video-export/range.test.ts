import { describe, expect, it } from "vitest"
import { clampRange, wrapText } from "@/lib/video-export/range"

describe("clampRange", () => {
  it("never lets a clip exceed 59 seconds, pulling the other thumb along", () => {
    expect(clampRange([10, 120], [10, 40], 200)).toEqual([61, 120])
    expect(clampRange([0, 120], [60, 120], 200)).toEqual([0, 59])
  })

  it("keeps a minimum length and stays inside the track", () => {
    expect(clampRange([39, 40], [10, 40], 200)).toEqual([39, 44])
    expect(clampRange([198, 200], [150, 200], 200)).toEqual([195, 200])
    expect(clampRange([10, 11], [10, 40], 200)).toEqual([6, 11])
  })
})

describe("wrapText", () => {
  const measure = (text: string) => text.length

  it("wraps on words and marks text that does not fit", () => {
    expect(wrapText(measure, "one two three", 7, 3)).toEqual(["one two", "three"])
    expect(wrapText(measure, "aaaa bbbb cccc", 4, 2)).toEqual(["aaaa", "bbbb…"])
  })
})
