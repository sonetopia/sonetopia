import { describe, expect, it } from "vitest"
import type { PlaylistSong } from "@/api/playlist-imports"
import { isPlaylistLink, selectionTotals, songsThatFit } from "@/lib/playlist-selection"

const song = (estimatedBytes: number): PlaylistSong => ({
  title: "Song",
  author: null,
  duration: 200,
  url: null,
  estimatedBytes,
  inLibrary: estimatedBytes === 0,
})

describe("isPlaylistLink", () => {
  it.each([
    "https://open.spotify.com/playlist/0123456789abcdefABCDEF?si=abc&utm_source=whatsapp",
    "https://open.spotify.com/intl-id/album/0123456789abcdefABCDEF",
    "https://music.youtube.com/playlist?list=PLabc&si=x",
    " https://www.youtube.com/playlist?list=PLabc",
  ])("takes %s", (url) => expect(isPlaylistLink(url)).toBe(true))

  it.each([
    "https://www.youtube.com/watch?v=jNQXAC9IVRw&list=PLabc",
    "https://youtu.be/jNQXAC9IVRw",
    "https://open.spotify.com/track/0123456789abcdefABCDEF",
    "https://notyoutube.com/playlist?list=PLabc",
    "a playlist",
  ])("leaves %s alone", (url) => expect(isPlaylistLink(url)).toBe(false))
})

describe("songsThatFit", () => {
  const songs = [song(40), song(0), song(70), song(20), song(30)]

  it("skips what does not fit and goes on with what does", () => {
    expect([...songsThatFit(songs, { room: 90, maxSongs: 50 })]).toEqual([0, 1, 3, 4])
  })

  it("does not count songs of the library", () => {
    expect([...songsThatFit(songs, { room: null, maxSongs: 1 })]).toEqual([0, 1])
    expect([...songsThatFit(songs, { room: 0, maxSongs: 50 })]).toEqual([1])
  })
})

describe("selectionTotals", () => {
  const songs = [song(40), song(0), song(70)]
  const all = new Set([0, 1, 2])

  it("tells which limit is passed", () => {
    expect(selectionTotals(songs, all, { room: 110, maxSongs: 2 })).toEqual({
      bytes: 110,
      tooLarge: false,
      tooMany: false,
    })
    expect(selectionTotals(songs, all, { room: 109, maxSongs: 1 })).toEqual({
      bytes: 110,
      tooLarge: true,
      tooMany: true,
    })
    expect(selectionTotals(songs, all, { room: null, maxSongs: 2 }).tooLarge).toBe(false)
  })
})
