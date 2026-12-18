import { describe, expect, it } from "vitest"
import { lineEnd, longEnough, rangeOf, tapLine } from "@/lib/video-export/lyric-range"
import { MAX_CLIP_SECONDS } from "@/lib/video-export/range"

/** A line every five seconds: line `i` runs from 5i to 5i + 5. */
const steady = Array.from({ length: 60 }, (_, i) => ({ time: i * 5, text: `line ${i}` }))

describe("lineEnd", () => {
  it("is when the next line starts, rounded up to a second", () => {
    const lines = [
      { time: 108.6, text: "a" },
      { time: 109.2, text: "b" },
    ]
    expect(lineEnd(lines, 0, 300)).toBe(110)
    expect(lineEnd(lines, 1, 300)).toBe(300)
  })
})

describe("rangeOf", () => {
  it("runs from the first line's second to the end of the last line", () => {
    const lines = [
      { time: 108.6, text: "a" },
      { time: 112.4, text: "b" },
      { time: 118, text: "c" },
    ]
    // the slider works in whole seconds, so 108.6 starts the clip at 108
    expect(rangeOf(lines, { first: 0, last: 1 }, 300)).toEqual([108, 118])
  })

  it("stays inside the song, even when the lines were shifted past it", () => {
    const shifted = [{ time: -1.5, text: "a" }, { time: 400, text: "b" }]
    expect(rangeOf(shifted, { first: 0, last: 0 }, 300)[0]).toBe(0)
    expect(rangeOf(shifted, { first: 1, last: 1 }, 300)).toEqual([300, 300])
  })

  it("holds a line longer than the maximum to the maximum", () => {
    const long = [
      { time: 0, text: "a very long note" },
      { time: 90, text: "next" },
    ]
    expect(rangeOf(long, { first: 0, last: 0 }, 200)).toEqual([0, MAX_CLIP_SECONDS])
  })
})

describe("longEnough", () => {
  it("needs the minimum length", () => {
    expect(longEnough([10, 14])).toBe(false)
    expect(longEnough([10, 15])).toBe(true)
  })
})

describe("tapLine", () => {
  it("selects the tapped line when nothing is selected", () => {
    expect(tapLine(steady, null, 7, 300)).toEqual({ first: 7, last: 7 })
  })

  it("stretches the selection down to a line outside it, filling the lines between", () => {
    expect(tapLine(steady, { first: 2, last: 4 }, 8, 300)).toEqual({ first: 2, last: 8 })
  })

  it("stretches the selection up to a line above it", () => {
    expect(tapLine(steady, { first: 5, last: 6 }, 2, 300)).toEqual({ first: 2, last: 6 })
  })

  it("unselects the last line on its own", () => {
    expect(tapLine(steady, { first: 2, last: 6 }, 6, 300)).toEqual({ first: 2, last: 5 })
  })

  it("unselects a middle line and everything after it, so no gap is left", () => {
    expect(tapLine(steady, { first: 2, last: 8 }, 5, 300)).toEqual({ first: 2, last: 4 })
  })

  it("clears the selection when the first line is tapped", () => {
    expect(tapLine(steady, { first: 2, last: 8 }, 2, 300)).toBeNull()
    expect(tapLine(steady, { first: 2, last: 2 }, 2, 300)).toBeNull()
  })

  it("starts a new selection when the tap is too far to stretch to", () => {
    // from line 2 (10s) to line 30 (155s) is far past the maximum
    expect(tapLine(steady, { first: 2, last: 4 }, 30, 300)).toEqual({ first: 30, last: 30 })
    expect(tapLine(steady, { first: 30, last: 31 }, 2, 300)).toEqual({ first: 2, last: 2 })
  })

  it("still stretches when the clip lands right on the maximum", () => {
    // lines 0..11 run from 0 to 60s, one second over; 0..10 is 55s
    expect(tapLine(steady, { first: 0, last: 0 }, 10, 300)).toEqual({ first: 0, last: 10 })
    expect(tapLine(steady, { first: 0, last: 0 }, 11, 300)).toEqual({ first: 11, last: 11 })
  })

  it("steps over empty lines when unselecting", () => {
    const gappy = steady.map((line, i) => (i === 4 ? { ...line, text: "" } : line))
    expect(tapLine(gappy, { first: 2, last: 8 }, 5, 300)).toEqual({ first: 2, last: 3 })
  })

  it("selects a line near the end of the song", () => {
    expect(tapLine(steady, null, 59, 300)).toEqual({ first: 59, last: 59 })
  })
})
