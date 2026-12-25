import { describe, expect, it, vi } from "vitest"
import { followPlayback, seedOf, subscribeToRoll } from "@/lib/fusion/roll"

describe("the film of a song", () => {
  it("stays the same while the song plays, also after going back in it", () => {
    const seed = seedOf("a")
    for (const position of [0, 30, 60, 12, 2, 40]) followPlayback("a", position)
    expect(seedOf("a")).toBe(seed)
  })

  it("is another one when the song starts again", () => {
    const listener = vi.fn()
    const stop = subscribeToRoll(listener)
    followPlayback("b", 100)
    const seed = seedOf("b")
    expect(listener).not.toHaveBeenCalled()
    followPlayback("b", 0.2)
    expect(seedOf("b")).not.toBe(seed)
    expect(listener).toHaveBeenCalledTimes(1)
    followPlayback("b", 0.5)
    expect(listener).toHaveBeenCalledTimes(1)
    stop()
  })

  it("is another one when the song comes back after a different one", () => {
    const seed = seedOf("c")
    seedOf("d")
    expect(seedOf("c")).not.toBe(seed)
  })
})
