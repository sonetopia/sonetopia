import { describe, expect, it } from "vitest"
import { closingOf } from "@/lib/video-export/frames"

const song = {
  lines: [
    { time: 10, text: "first words" },
    { time: 14, text: "last words" },
    { time: 17.5, text: "" },
  ],
  title: "Senja",
  artist: "Malam",
  duration: 18,
  cover: null,
}

describe("closingOf", () => {
  it("stops where the clip does, except in cinematic code", () => {
    const clip = { last: 0, end: 14 }
    expect(closingOf({ ...song, theme: "code", clip })).toEqual({ end: 14, fade: 0 })
    expect(closingOf({ ...song, theme: "cinematic", clip }).end).toBeGreaterThan(16)
  })

  it("fades the music out when the song goes on after the clip, and not when it is over", () => {
    expect(closingOf({ ...song, theme: "cinematic", clip: { last: 0, end: 14 } }).fade).toBeGreaterThan(0)
    expect(closingOf({ ...song, theme: "cinematic", clip: { last: 2, end: 18 } }).fade).toBe(0)
  })
})
