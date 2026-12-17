import { describe, expect, it } from "vitest"
import { lineAtEnd, lineAtStart, lineEnd } from "@/lib/video-export/lyric-range"

const lines = [
  { time: 104.2, text: "Nobody said it was easy" },
  { time: 108.6, text: "Oh, it's such a shame" },
  { time: 109.2, text: "For us to part" },
  { time: 113.4, text: "" },
  { time: 118, text: "Oh, take me back" },
]

describe("lineAtStart", () => {
  it("finds a line whose time has a fraction, which the slider floors", () => {
    // picking the 108.6s line (shown as 1:49) starts the clip at 108
    expect(lineAtStart(lines, 108)).toBe(1)
    expect(lineAtStart(lines, 109)).toBe(2)
  })

  it("lets the picked line win when two share a second", () => {
    const shared = [
      { time: 50.1, text: "a" },
      { time: 50.8, text: "b" },
    ]
    expect(lineAtStart(shared, 50)).toBe(1)
    expect(lineAtStart(shared, 50, 0)).toBe(0)
  })

  it("skips empty lines and returns -1 before the first one", () => {
    expect(lineAtStart(lines, 114)).toBe(2)
    expect(lineAtStart(lines, 10)).toBe(-1)
  })
})

describe("lineAtEnd", () => {
  it("matches the end of a line, which is when the next one starts", () => {
    expect(lineEnd(lines, 1, 300)).toBe(110)
    expect(lineAtEnd(lines, 110, 300)).toBe(1)
    expect(lineAtEnd(lines, 150, 300)).toBe(-1)
  })
})
