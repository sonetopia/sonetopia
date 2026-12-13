import { describe, expect, it } from "vitest"
import { activeLineIndex, cleanArtist, cleanTitle, lookupTerms, parseLrc } from "@/lib/lyrics"

describe("parseLrc", () => {
  it("parses stamps, skips metadata tags, and sorts by time", () => {
    const lines = parseLrc("[ar:Someone]\n[00:12.50]Second\n[00:01.00]First\n[01:02]Third")
    expect(lines).toEqual([
      { time: 1, text: "First" },
      { time: 12.5, text: "Second" },
      { time: 62, text: "Third" },
    ])
  })

  it("repeats a line that carries several stamps", () => {
    expect(parseLrc("[00:01.00][00:05.00]Chorus").map((line) => line.time)).toEqual([1, 5])
  })
})

describe("activeLineIndex", () => {
  const lines = [
    { time: 1, text: "a" },
    { time: 5, text: "b" },
    { time: 9, text: "c" },
  ]
  it("finds the line being sung", () => {
    expect(activeLineIndex(lines, 0.5)).toBe(-1)
    expect(activeLineIndex(lines, 1)).toBe(0)
    expect(activeLineIndex(lines, 7)).toBe(1)
    expect(activeLineIndex(lines, 100)).toBe(2)
  })
})

describe("metadata cleanup", () => {
  it("strips video-site noise", () => {
    expect(cleanTitle("Song Name (Official Music Video)")).toBe("Song Name")
    expect(cleanTitle("Song Name [Lyrics] | Extra")).toBe("Song Name")
    expect(cleanArtist("Band - Topic")).toBe("Band")
    expect(cleanArtist("BandVEVO")).toBe("Band")
  })

  it("splits 'Artist - Title' uploads", () => {
    expect(lookupTerms({ title: "Band - Song (Official Audio)", artist: "Uploader" })).toEqual({
      title: "Song",
      artist: "Band",
      fallbackArtist: "Uploader",
    })
  })
})
