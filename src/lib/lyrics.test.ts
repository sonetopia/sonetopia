// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { activeLineIndex, cleanArtist, cleanTitle, lookupTerms, lyricsFromText, parseLrc } from "@/lib/lyrics"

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

describe("lyricsFromText", () => {
  it("treats a file with timestamps as synced, ignoring a BOM", () => {
    const lyrics = lyricsFromText("\uFEFF[ar:X]\n[00:01.00]Hello\n[00:03.00]World")
    expect(lyrics).toEqual({
      kind: "synced",
      lines: [
        { time: 1, text: "Hello" },
        { time: 3, text: "World" },
      ],
      plain: "Hello\nWorld",
    })
  })

  it("treats a file without timestamps as plain text", () => {
    expect(lyricsFromText("  Hello\nWorld \n")).toEqual({ kind: "plain", text: "Hello\nWorld" })
  })

  it("returns null for an empty file", () => {
    expect(lyricsFromText(" \n ")).toBeNull()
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

describe("getLyrics (network)", () => {
  const record = {
    id: 42,
    trackName: "Song",
    artistName: "Band",
    albumName: null,
    duration: 200,
    instrumental: false,
    plainLyrics: "la la",
    syncedLyrics: "[00:01.00]la la",
  }
  const baseTrack = {
    id: "t1",
    title: "Song",
    artist: "Band",
    album: "",
    kind: "music" as const,
    duration: 200,
    tags: [],
    addedAt: "2026-01-01",
  }
  const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json", ...headers },
    })

  // fresh module per test: the rate-limit block and caches are module state
  async function load() {
    vi.resetModules()
    return import("@/lib/lyrics")
  }

  beforeEach(() => localStorage.clear())
  afterEach(() => vi.unstubAllGlobals())

  it("does not call LRCLIB for a track marked as having no lyrics", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    const { getLyrics } = await load()
    const result = await getLyrics({ ...baseTrack, lrclibId: null, lyricsPinned: true })
    expect(result.lyrics).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("loads a stored id with one request and serves it from storage afterwards", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(record))
    vi.stubGlobal("fetch", fetchMock)
    const { getLyrics } = await load()

    const first = await getLyrics({ ...baseTrack, lrclibId: 42 })
    expect(first.lyrics?.kind).toBe("synced")
    expect(first.matched).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toContain("/get/42")

    const again = await (await load()).getLyrics({ ...baseTrack, id: "t2", lrclibId: 42 })
    expect(again.recordId).toBe(42)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("reports a new automatic match", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json([record])))
    const { getLyrics } = await load()
    const result = await getLyrics(baseTrack)
    expect(result).toMatchObject({ recordId: 42, matched: true })
  })

  it("honours Retry-After and sends nothing until it passes", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({}, 429, { "Retry-After": "60" }))
    vi.stubGlobal("fetch", fetchMock)
    const { getLyrics, LyricsRateLimitedError } = await load()

    await expect(getLyrics(baseTrack)).rejects.toBeInstanceOf(LyricsRateLimitedError)
    await expect(getLyrics({ ...baseTrack, id: "t3" })).rejects.toBeInstanceOf(
      LyricsRateLimitedError
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
