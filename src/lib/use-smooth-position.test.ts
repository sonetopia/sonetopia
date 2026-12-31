// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react"
import { createElement, type ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { StageWindowContext, type StageWindow } from "@/lib/stage-window"
import { MAX_LEAD_SECONDS, useSmoothPosition } from "@/lib/use-smooth-position"

describe("useSmoothPosition", () => {
  let now = 0
  let callbacks: FrameRequestCallback[] = []

  /** Advance the fake clock and run one animation frame. */
  const frame = (ms: number) => {
    now += ms
    const pending = callbacks
    callbacks = []
    act(() => pending.forEach((cb) => cb(now)))
  }

  beforeEach(() => {
    now = 1000
    callbacks = []
    vi.spyOn(performance, "now").mockImplementation(() => now)
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => callbacks.push(cb))
    vi.stubGlobal("cancelAnimationFrame", () => {
      callbacks = []
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it("returns the raw position while paused", () => {
    const { result, rerender } = renderHook(({ p, playing }) => useSmoothPosition(p, playing), {
      initialProps: { p: 10, playing: false },
    })
    expect(result.current).toBe(10)
    rerender({ p: 12, playing: false })
    expect(result.current).toBe(12)
  })

  it("runs ahead of the coarse position between timeupdates", () => {
    const { result } = renderHook(() => useSmoothPosition(10, true))
    frame(100)
    expect(result.current).toBeCloseTo(10.1, 2)
    frame(100)
    expect(result.current).toBeCloseTo(10.2, 2)
  })

  it("runs on the frames and the clock of the window it is in", () => {
    const frames: FrameRequestCallback[] = []
    // opened a moment ago, so its clock says something else than the one of the page
    const view = {
      performance: { now: () => 20 },
      requestAnimationFrame: (callback: FrameRequestCallback) => frames.push(callback),
      cancelAnimationFrame: () => {},
    } as unknown as StageWindow
    const { result } = renderHook(() => useSmoothPosition(10, true), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(StageWindowContext, { value: view }, children),
    })
    expect(callbacks).toHaveLength(0)
    act(() => frames.shift()!(120))
    expect(result.current).toBeCloseTo(10.1, 2)
  })

  it("never runs backwards when a timeupdate lands behind the estimate", () => {
    const { result, rerender } = renderHook(({ p }) => useSmoothPosition(p, true), {
      initialProps: { p: 10 },
    })
    frame(200)
    const ahead = result.current
    expect(ahead).toBeCloseTo(10.2, 2)

    // Audio reports 10.05 while the estimate is already at 10.2.
    rerender({ p: 10.05 })
    expect(result.current).toBeGreaterThanOrEqual(ahead)
    frame(16)
    expect(result.current).toBeGreaterThanOrEqual(ahead)
  })

  it("snaps to the new position on a seek", () => {
    const { result, rerender } = renderHook(({ p }) => useSmoothPosition(p, true), {
      initialProps: { p: 10 },
    })
    frame(100)
    rerender({ p: 60 })
    // The raw position is used for the render before the next frame re-anchors.
    expect(result.current).toBe(60)
    // The first frame re-anchors at 60 (no jump back to the old estimate), then it runs on.
    frame(16)
    expect(result.current).toBeCloseTo(60, 2)
    frame(16)
    expect(result.current).toBeCloseTo(60.016, 2)
  })

  it.each([0, 300, 600, 900, 3000])("runs smoothly when the audio starts %i ms late", (late) => {
    const { result, rerender } = renderHook(({ p }) => useSmoothPosition(p, true), { initialProps: { p: 0 } })
    const songAt = () => Math.max(0, now - 1000 - late) / 1000
    const seen: number[] = []
    let reported = 0
    for (let passed = 0; passed < late + 6000; passed += 16) {
      frame(16)
      seen.push(result.current)
      // like a browser: four times a second
      if (songAt() - reported >= 0.25) {
        reported = songAt()
        rerender({ p: reported })
        seen.push(result.current)
      }
    }
    expect(seen.every((time, index) => index === 0 || time >= seen[index - 1])).toBe(true)
    // it has caught up with the song, and moves with every frame
    expect(Math.abs(result.current - songAt())).toBeLessThan(0.2)
    const before = result.current
    frame(16)
    expect(result.current - before).toBeGreaterThan(0.008)
    expect(result.current - before).toBeLessThan(0.024)
  })

  it("follows a short seek back", () => {
    const { result, rerender } = renderHook(({ p }) => useSmoothPosition(p, true), { initialProps: { p: 10 } })
    frame(100)
    rerender({ p: 9.5 })
    frame(16)
    expect(result.current).toBeCloseTo(9.5, 2)
  })

  it("caps lead ahead of the last timeupdate when playback stalls", () => {
    const { result } = renderHook(() => useSmoothPosition(10, true))
    frame(2000)
    expect(result.current).toBeCloseTo(10 + MAX_LEAD_SECONDS, 2)
  })
})
