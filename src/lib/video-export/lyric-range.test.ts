import { describe, expect, it } from "vitest"
import {
  OPENING,
  endingIndex,
  hasOpening,
  lineEnd,
  longEnough,
  rangeOf,
  tapLine,
  wholeSong,
} from "@/lib/video-export/lyric-range"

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

  it("lets a long line run its whole length", () => {
    const long = [
      { time: 0, text: "a very long note" },
      { time: 90, text: "next" },
    ]
    expect(rangeOf(long, { first: 0, last: 0 }, 200)).toEqual([0, 90])
  })
})

describe("the ending", () => {
  /** What LRCLIB sends: the last words, then an empty line where the singing stops. */
  const closed = [
    { time: 10, text: "first" },
    { time: 20, text: "last" },
    { time: 26.4, text: "" },
  ]

  it("is the empty line after the last words", () => {
    expect(endingIndex(closed, 48.7)).toBe(2)
  })

  it("is not there when the last words run to the end, or nothing follows them", () => {
    expect(endingIndex(closed.slice(0, 2), 48.7)).toBeNull()
    expect(endingIndex(closed, 26.9)).toBeNull()
    expect(endingIndex([], 48.7)).toBeNull()
  })

  it("takes the clip to the very end of the song", () => {
    const selection = tapLine(closed, { first: 1, last: 1 }, 2, 48.7)
    expect(selection).toEqual({ first: 1, last: 2 })
    expect(rangeOf(closed, selection!, 48.7)).toEqual([20, 48.7])
    // without it, the clip stops where the singing does
    expect(rangeOf(closed, { first: 1, last: 1 }, 48.7)).toEqual([20, 27])
  })

  it("can be unselected again", () => {
    expect(tapLine(closed, { first: 0, last: 2 }, 2, 48.7)).toEqual({ first: 0, last: 1 })
  })
})

describe("the opening", () => {
  const song = [
    { time: 0, text: "" },
    { time: 12.6, text: "first" },
    { time: 20, text: "second" },
    { time: 26.4, text: "" },
  ]

  it("is the music before the first words, if there is any", () => {
    expect(hasOpening(song)).toBe(true)
    expect(hasOpening([{ time: 0.4, text: "at once" }])).toBe(false)
    expect(hasOpening([{ time: -1.5, text: "shifted" }])).toBe(false)
    expect(hasOpening([])).toBe(false)
  })

  it("starts the clip at the very first second", () => {
    const selection = tapLine(song, { first: 1, last: 2 }, OPENING, 48.7)
    expect(selection).toEqual({ first: OPENING, last: 2 })
    expect(rangeOf(song, selection!, 48.7)).toEqual([0, 27])
  })

  it("can be picked first, and stretched from there", () => {
    const opening = tapLine(song, null, OPENING, 48.7)
    // up to the first words, not to the empty line at 0:00
    expect(rangeOf(song, opening!, 48.7)).toEqual([0, 13])
    expect(tapLine(song, opening, 2, 48.7)).toEqual({ first: OPENING, last: 2 })
  })

  it("can be unselected on its own", () => {
    expect(tapLine(song, { first: OPENING, last: 3 }, OPENING, 48.7)).toEqual({ first: 1, last: 3 })
    expect(tapLine(song, { first: OPENING, last: OPENING }, OPENING, 48.7)).toBeNull()
  })

  it("stays when the lines after it are unselected", () => {
    expect(tapLine(song, { first: OPENING, last: 3 }, 2, 48.7)).toEqual({ first: OPENING, last: 1 })
  })
})

describe("wholeSong", () => {
  it("runs from the first second to the last, with or without an opening or an ending", () => {
    for (const lines of [
      [{ time: 12.6, text: "a" }, { time: 26.4, text: "" }],
      [{ time: 0.4, text: "a" }, { time: 20, text: "b" }],
      [{ time: -1.5, text: "a" }],
    ]) {
      expect(rangeOf(lines, wholeSong(lines), 48.7)).toEqual([0, 48.7])
    }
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

  it("stretches however far the tap is", () => {
        expect(tapLine(steady, { first: 2, last: 4 }, 30, 300)).toEqual({ first: 2, last: 30 })
    expect(tapLine(steady, { first: 30, last: 31 }, 2, 300)).toEqual({ first: 2, last: 31 })
  })

  it("keeps stretching past a minute", () => {
        expect(tapLine(steady, { first: 0, last: 0 }, 10, 300)).toEqual({ first: 0, last: 10 })
    expect(tapLine(steady, { first: 0, last: 0 }, 11, 300)).toEqual({ first: 0, last: 11 })
  })

  it("steps over empty lines when unselecting", () => {
    const gappy = steady.map((line, i) => (i === 4 ? { ...line, text: "" } : line))
    expect(tapLine(gappy, { first: 2, last: 8 }, 5, 300)).toEqual({ first: 2, last: 3 })
  })

  it("selects a line near the end of the song", () => {
    expect(tapLine(steady, null, 59, 300)).toEqual({ first: 59, last: 59 })
  })
})
