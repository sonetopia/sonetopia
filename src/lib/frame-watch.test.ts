import { describe, expect, it } from "vitest"
import { FrameWatch } from "@/lib/frame-watch"

/** Seconds until a device that draws `fps(second)` frames is found too slow; null if it never is. */
function noticedAfter(fps: (second: number) => number, seconds = 30, watch = new FrameWatch(), from = 0) {
  for (let now = from; now < from + seconds * 1000; now += 1000 / fps((now - from) / 1000)) {
    if (watch.tick(now)) return (now - from) / 1000
  }
  return null
}

describe("FrameWatch", () => {
  it("notices a device that cannot keep up, within seconds", () => {
    for (const fps of [2, 8, 15, 24]) {
      const after = noticedAfter(() => fps)
      expect(after).toBeGreaterThan(4)
      expect(after).toBeLessThan(9)
    }
  })

  it("leaves alone what runs well, also at the 30 frames of a phone that saves power", () => {
    expect(noticedAfter(() => 60)).toBeNull()
    expect(noticedAfter(() => 29.5)).toBeNull()
  })

  it("ignores a slow start and a hiccup", () => {
    expect(noticedAfter((second) => (second < 2 ? 5 : 60))).toBeNull()
    expect(noticedAfter((second) => (second % 8 < 2 ? 10 : 60))).toBeNull()
  })

  it("starts over after the page was hidden, and when told to", () => {
    const watch = new FrameWatch()
    expect(noticedAfter(() => 15, 5, watch)).toBeNull()
    // it would have been found too slow now
    expect(noticedAfter(() => 15, 5, watch, 60_000)).toBeNull()
    watch.restart()
    expect(noticedAfter(() => 15, 5, watch, 65_000)).toBeNull()
  })
})
