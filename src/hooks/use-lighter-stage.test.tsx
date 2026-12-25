import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

describe("useLighterStage", () => {
  let now = 0
  let callbacks: FrameRequestCallback[] = []

  const play = (seconds: number, fps: number) => {
    for (const end = now + seconds * 1000; now < end; ) {
      now += 1000 / fps
      const pending = callbacks
      callbacks = []
      act(() => pending.forEach((callback) => callback(now)))
    }
  }
  /** What it remembers lasts as long as the page, so every test gets a new one. */
  const open = async (onStillSlow = vi.fn()) => {
    const { useLighterStage } = await import("@/hooks/use-lighter-stage")
    const view = () =>
      renderHook(({ isWatching }) => useLighterStage(isWatching, onStillSlow), { initialProps: { isWatching: true } })
    return { view, onStillSlow }
  }

  beforeEach(() => {
    vi.resetModules()
    now = 0
    callbacks = []
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => callbacks.push(callback))
    vi.stubGlobal("cancelAnimationFrame", () => {
      callbacks = []
    })
  })
  afterEach(() => {
    document.body.replaceChildren()
    vi.unstubAllGlobals()
  })

  it("gets lighter first, and only speaks up when that does not help", async () => {
    const { view, onStillSlow } = await open()
    const { result, unmount } = view()
    play(9, 12)
    expect(result.current).toBe(true)
    expect(onStillSlow).not.toHaveBeenCalled()
    play(9, 12)
    expect(onStillSlow).toHaveBeenCalledTimes(1)

    // the next song starts light, and is not told again
    unmount()
    const next = view()
    expect(next.result.current).toBe(true)
    play(20, 12)
    expect(onStillSlow).toHaveBeenCalledTimes(1)
  })

  it("says nothing when the lighter picture is enough", async () => {
    const { view, onStillSlow } = await open()
    const { result } = view()
    play(9, 12)
    play(30, 45)
    expect(result.current).toBe(true)
    expect(onStillSlow).not.toHaveBeenCalled()
  })

  it("does not blame the theme for what an open dialog does", async () => {
    const { view } = await open()
    const { result } = view()
    const dialog = document.createElement("div")
    dialog.setAttribute("role", "dialog")
    document.body.append(dialog)
    play(20, 8)
    expect(result.current).toBe(false)
  })

  it("does not watch while the song is paused", async () => {
    const { view } = await open()
    const { result, rerender } = view()
    rerender({ isWatching: false })
    play(20, 8)
    expect(result.current).toBe(false)
  })
})
