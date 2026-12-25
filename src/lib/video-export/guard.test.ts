import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { GRAPHICS_LOST, STALLED, guardExport } from "@/lib/video-export/guard"

const never = () => new Promise<void>(() => {})

describe("guardExport", () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  const start = () => {
    const canvas = new EventTarget()
    const controller = new AbortController()
    return { canvas, controller, guard: guardExport(canvas, controller.signal) }
  }

  it("passes on what a step gives", async () => {
    const { guard } = start()
    await expect(guard.step(Promise.resolve(7))).resolves.toBe(7)
    await expect(guard.step(Promise.reject(new Error("no room")))).rejects.toThrow("no room")
    guard.stop()
  })

  it("ends a wait for an encoder that went with the graphics card", async () => {
    const { canvas, guard } = start()
    const waiting = expect(guard.step(never())).rejects.toThrow(GRAPHICS_LOST)
    canvas.dispatchEvent(new Event("contextlost"))
    await waiting
    guard.stop()
  })

  it("fails the next step when it broke between two of them", async () => {
    const { canvas, guard } = start()
    canvas.dispatchEvent(new Event("contextlost"))
    await expect(guard.step(Promise.resolve())).rejects.toThrow(GRAPHICS_LOST)
    guard.stop()
  })

  it("can be cancelled during a wait", async () => {
    const { controller, guard } = start()
    const waiting = expect(guard.step(never())).rejects.toMatchObject({ name: "AbortError" })
    controller.abort()
    await waiting
    guard.stop()
  })

  it("gives up on a step that never ends, but not on a long export", async () => {
    const { guard } = start()
    for (let step = 0; step < 10; step += 1) {
      const slow = guard.step(new Promise<void>((resolve) => void setTimeout(resolve, 15_000)))
      await vi.advanceTimersByTimeAsync(15_000)
      await slow
    }
    const waiting = expect(guard.step(never())).rejects.toThrow(STALLED)
    await vi.advanceTimersByTimeAsync(21_000)
    await waiting
    guard.stop()
    expect(vi.getTimerCount()).toBe(0)
  })
})
