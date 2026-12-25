import { describe, expect, it } from "vitest"
import { loudnessAt } from "@/lib/video-export/fade"

describe("loudnessAt", () => {
  it("leaves the music alone until the fade starts", () => {
    expect(loudnessAt(10, 30, 4)).toBe(1)
    expect(loudnessAt(26, 30, 4)).toBe(1)
  })

  it("only ever gets softer, down to silence at the end", () => {
    let previous = 1
    for (let time = 26.1; time < 30; time += 0.1) {
      const loudness = loudnessAt(time, 30, 4)
      expect(loudness).toBeLessThan(previous)
      previous = loudness
    }
    expect(loudnessAt(30, 30, 4)).toBe(0)
    expect(loudnessAt(31, 30, 4)).toBe(0)
  })

  it("does nothing without a fade, not even at the end", () => {
    expect(loudnessAt(30, 30, 0)).toBe(1)
  })
})
