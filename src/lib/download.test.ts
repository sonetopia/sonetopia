import { unzipSync } from "fflate"
import { describe, expect, it } from "vitest"
import {
  downloadBaseName,
  extensionForMime,
  lyricsExport,
  safeFileName,
  toLrc,
  zipFiles,
} from "@/lib/download"

describe("extensionForMime", () => {
  it("maps the supported audio and cover types", () => {
    expect(extensionForMime("audio/mpeg", "bin")).toBe("mp3")
    expect(extensionForMime("audio/mp4", "bin")).toBe("m4a")
    expect(extensionForMime("audio/wav", "bin")).toBe("wav")
    expect(extensionForMime("image/jpeg", "bin")).toBe("jpg")
    expect(extensionForMime("image/webp", "bin")).toBe("webp")
  })

  it("ignores parameters and case, and falls back for unknown types", () => {
    expect(extensionForMime("Audio/OGG; codecs=vorbis", "bin")).toBe("ogg")
    expect(extensionForMime("audio/unknown", "mp3")).toBe("mp3")
    expect(extensionForMime(null, "mp3")).toBe("mp3")
  })
})

describe("file names", () => {
  it("removes characters a file system rejects", () => {
    expect(safeFileName('AC/DC: "Back in Black"?')).toBe("ACDC Back in Black")
  })

  it("drops a trailing dot and falls back when nothing is left", () => {
    expect(safeFileName("Wait...")).toBe("Wait")
    expect(safeFileName("???")).toBe("sonetopia")
  })

  it("puts the artist first when there is one", () => {
    expect(downloadBaseName({ title: "Song", artist: "Band" })).toBe("Band - Song")
    expect(downloadBaseName({ title: "Song", artist: " " })).toBe("Song")
  })
})

describe("lyrics export", () => {
  it("writes LRC timestamps in minutes, seconds and hundredths", () => {
    expect(
      toLrc([
        { time: 1.5, text: "One" },
        { time: 62.25, text: "Two" },
        { time: 599.999, text: "Three" },
      ])
    ).toBe("[00:01.50]One\n[01:02.25]Two\n[10:00.00]Three")
  })

  it("is an .lrc for synced lyrics and a .txt for plain ones", () => {
    expect(lyricsExport({ kind: "synced", lines: [{ time: 3, text: "Hi" }], plain: "Hi" })).toEqual({
      content: "[00:03.00]Hi",
      extension: "lrc",
    })
    expect(lyricsExport({ kind: "plain", text: "Hello" })).toEqual({ content: "Hello", extension: "txt" })
  })

  it("has nothing to export for instrumentals or missing lyrics", () => {
    expect(lyricsExport({ kind: "instrumental" })).toBeNull()
    expect(lyricsExport(null)).toBeNull()
  })
})

describe("zipFiles", () => {
  it("keeps every file under its own name", () => {
    const zip = zipFiles([
      { name: "a.mp3", data: new Uint8Array([1, 2, 3]) },
      { name: "a.lrc", data: new TextEncoder().encode("[00:01.00]Hi") },
    ])
    const files = unzipSync(zip)
    expect(Object.keys(files).sort()).toEqual(["a.lrc", "a.mp3"])
    expect([...files["a.mp3"]]).toEqual([1, 2, 3])
  })
})
