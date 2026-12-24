import { describe, expect, it } from "vitest"
import {
  MAX_CARD_LINES,
  balanceLyric,
  cardColors,
  cardLines,
  contrastWithWhite,
  fitLyrics,
  selectedTexts,
  startingSelection,
  tapCardLine,
  wrapLyric,
} from "@/lib/lyric-card"

/** Every character is as wide as `size / 2`. */
const measureAt = (size: number) => (text: string) => (text.length * size) / 2
const measure = measureAt(20)

const plain = (text: string) => cardLines({ kind: "plain", text })
const pixels = (...groups: [count: number, r: number, g: number, b: number][]) =>
  groups.flatMap(([count, r, g, b]) => Array.from({ length: count }, () => [r, g, b, 255]).flat())
const rgb = (hex: string) =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as [number, number, number]

describe("picking lines", () => {
  const lines = plain("one\ntwo\n\nthree\nfour\nfive\nsix")

  it("reads timed and plain lyrics alike", () => {
    const synced = cardLines({ kind: "synced", plain: null, lines: [{ time: 12.5, text: " hi " }] })
    expect(synced).toEqual([{ time: 0, text: "hi" }])
    expect(lines.map((line) => line.text)).toEqual(["one", "two", "", "three", "four", "five", "six"])
  })

  it("starts at the line being sung, or the closest one with words", () => {
    expect(startingSelection(lines, 3)).toEqual({ first: 3, last: 3 })
    expect(startingSelection(lines, 2)).toEqual({ first: 1, last: 1 })
    expect(startingSelection(lines, -1)).toEqual({ first: 0, last: 0 })
    expect(startingSelection(plain("\n\n"), 1)).toBeNull()
  })

  it("stretches to the tapped line and skips the empty ones", () => {
    const selection = tapCardLine(lines, { first: 1, last: 1 }, 4)
    expect(selection).toEqual({ first: 1, last: 4 })
    expect(selectedTexts(lines, selection)).toEqual(["two", "three", "four"])
  })

  it("starts over at the tapped line when that would be too many", () => {
    const five = tapCardLine(lines, { first: 0, last: 0 }, 5)
    expect(selectedTexts(lines, five)).toHaveLength(MAX_CARD_LINES)
    expect(tapCardLine(lines, five, 6)).toEqual({ first: 6, last: 6 })
  })
})

describe("card colours", () => {
  it("puts the cover's main colour first", () => {
    const [first] = cardColors(pixels([60, 30, 60, 200], [30, 200, 40, 40], [10, 128, 128, 128]))
    const [r, g, b] = rgb(first)
    expect(b).toBeGreaterThan(Math.max(r, g))
  })

  it("is always dark enough for white text, even for a white or yellow cover", () => {
    for (const cover of [pixels([50, 255, 255, 255]), pixels([50, 250, 230, 40]), []]) {
      const colors = cardColors(cover)
      expect(colors.length).toBeGreaterThanOrEqual(2)
      for (const color of colors) expect(contrastWithWhite(rgb(color))).toBeGreaterThanOrEqual(4.4)
    }
  })

  it("keeps pastels colourful, so pink and yellow stay two colours", () => {
    const [yellow, pink] = cardColors(pixels([50, 255, 243, 160], [50, 247, 198, 217])).map(rgb)
    expect(yellow[0] - yellow[2]).toBeGreaterThan(60)
    expect(pink[0] - pink[1]).toBeGreaterThan(60)
  })

  it("never offers the same colour twice", () => {
    const colors = cardColors(pixels([50, 210, 96, 26], [50, 200, 90, 30], [50, 0, 0, 0]))
    expect(new Set(colors).size).toBe(colors.length)
  })
})

describe("laying out the lyrics", () => {
  it("wraps between words", () => {
    expect(wrapLyric(measure, "aaaa bbbb cccc", 100)).toEqual({ rows: ["aaaa bbbb", "cccc"], split: false })
  })

  it("breaks Japanese between characters without calling it a cut word", () => {
    expect(wrapLyric(measure, "夜に駆ける夜に駆ける", 60)).toEqual({ rows: ["夜に駆ける夜", "に駆ける"], split: false })
  })

  it("cuts a word only when it is wider than the card", () => {
    expect(wrapLyric(measure, "hi abcdefghijkl", 100)).toEqual({
      rows: ["hi", "abcdefghij", "kl"],
      split: true,
    })
  })

  it("leaves no single word on the last row when the rows can be evened out", () => {
    expect(wrapLyric(measure, "these words have no times", 200).rows).toEqual(["these words have no", "times"])
    expect(balanceLyric(measure, "these words have no times", 200)).toEqual(["these words", "have no times"])
    expect(balanceLyric(measure, "short", 200)).toEqual(["short"])
  })

  it("uses bigger type for fewer words", () => {
    const short = fitLyrics(measureAt, ["hello"], 900, 800)
    const long = fitLyrics(measureAt, Array(5).fill("a line with quite a few words in it"), 900, 800)
    expect(short.size).toBeGreaterThan(long.size)
  })

  it("shrinks the type rather than cutting a long word", () => {
    const { size, lines } = fitLyrics(measureAt, ["supercalifragilistic"], 900, 800)
    expect(lines).toEqual([["supercalifragilistic"]])
    expect(size).toBeLessThanOrEqual(90)
  })

  it("ends in an ellipsis when even the smallest type does not fit", () => {
    const { lines } = fitLyrics(measureAt, ["word ".repeat(400)], 900, 800)
    expect(lines[0].length * 44 * 1.14).toBeLessThanOrEqual(800)
    expect(lines[0].at(-1)).toMatch(/…$/)
  })
})
