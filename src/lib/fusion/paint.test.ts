// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CAST, buildFilm, shapeOf } from "@/lib/fusion/film"
import { Lens } from "@/lib/fusion/lens"
import { FusionPainter, pageRegion } from "@/lib/fusion/paint"
import type { LyricLine } from "@/lib/lyrics"

/** What was written since the last frame, and how deep the canvas is in saved states. */
let written: string[]
let depth: number
let canvases: Set<HTMLCanvasElement>
let broken: string[]

beforeEach(() => {
  written = []
  depth = 0
  broken = []
  canvases = new Set()
  vi.stubGlobal("Path2D", class {})
  const contexts = new WeakMap<HTMLCanvasElement, unknown>()
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement, kind: string) {
    // no graphics card here, so this is also how it looks without one
    if (kind !== "2d") return null as never
    canvases.add(this)
    const known = contexts.get(this)
    if (known) return known as never
    const gradient = { addColorStop: () => {} }
    const own: Record<string, unknown> = {
      canvas: this,
      globalAlpha: 1,
      measureText: (text: string) => ({ width: Array.from(text).length * 48 }),
      createRadialGradient: () => gradient,
      createLinearGradient: () => gradient,
      fillText: (text: string) => written.push(text),
      save: () => (depth += 1),
      restore: () => (depth -= 1),
    }
    const ctx = new Proxy(own, {
      get: (target, key: string) =>
        target[key] ??
        ((...args: unknown[]) => {
          if (args.some((arg) => typeof arg === "number" && !Number.isFinite(arg))) broken.push(key)
        }),
    })
    contexts.set(this, ctx)
    return ctx as never
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const phone = { width: 390, height: 844 }
const screen = { width: 1600, height: 900 }
const usual: LyricLine[] = Array.from({ length: 24 }, (_, i) => ({ time: 6 + i * 3, text: `kata ke ${i} never leave the light` }))
const play = (lines: LyricLine[], size: typeof phone, seed: number, step: number, meta = { title: "Senja", artist: "Malam" }) => {
  const film = buildFilm(lines, { ...meta, duration: 90 }, shapeOf(size), seed)
  const painter = new FusionPainter()
  const ctx = document.createElement("canvas").getContext("2d")!
  const paint = (time: number) => {
    written = []
    painter.paint(ctx, { film, time, ...size, pixelRatio: 1, cover: null, tint: [255, 170, 90] })
  }
  for (let time = 0; time < 90; time += step) {
    paint(time)
    expect(depth).toBe(0)
  }
  expect(broken).toEqual([])
  return { film, paint, painter }
}

describe("FusionPainter", () => {
  it("has written every line by the time it is over, in every scene there is", () => {
    for (const size of [phone, screen]) {
      const missing = new Set(CAST.filter((scene) => scene.fits.includes(shapeOf(size))).map((scene) => scene.id))
      for (let seed = 1; seed <= 12 && missing.size > 0; seed += 1) {
        const { film, paint } = play(usual, size, seed, 0.9)
        for (const act of film.acts.filter((each) => !each.isTitle)) {
          missing.delete(act.scene)
          for (const line of act.lines) {
            paint(line.typedTo + 0.01)
            for (const word of line.words) expect(written).toContain(word.text)
          }
        }
      }
      expect([...missing]).toEqual([])
    }
  })

  it("does not trip over unusual songs", () => {
    const long = "seandainya semua kata yang pernah kuucapkan kembali kepadaku malam ini juga tanpa pernah kuminta sekalipun dalam hidupku"
    const odd = [
      { time: 0, text: long },
      { time: 4, text: "夜の街を歩いて君を探している" },
      { time: 8, text: "Aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" },
    ]
    // enough films for every scene to get something odd to show
    for (let seed = 1; seed <= 10; seed += 1) {
      const lines = [0, 12, 24, 36].flatMap((start) => odd.map(({ time, text }) => ({ time: start + time, text })))
      play(lines, seed % 2 === 0 ? phone : screen, seed, 1.1)
      play([], seed % 2 === 0 ? phone : screen, seed, 9)
      play([{ time: 1, text: "a" }, { time: 1, text: "b" }, { time: 1.02, text: "c" }], phone, seed, 2.3, { title: "", artist: "" })
    }
  })

  it("gives its memory back, and can start again", () => {
    const { paint, painter } = play(usual, phone, 1, 30)
    painter.release()
    expect([...canvases].filter((canvas) => canvas.width > 1)).toHaveLength(1)
    paint(20)
    expect(written.length).toBeGreaterThan(0)
  })
})

describe("the lens", () => {
  const film = buildFilm(usual, { title: "Senja", artist: "Malam", duration: 90 }, "tall", 1)
  const fakeLens = () => ({ isLost: false, canvas: document.createElement("canvas"), draw: vi.fn(), release: vi.fn() })
  const paint = (painter: FusionPainter) =>
    painter.paint(document.createElement("canvas").getContext("2d")!, {
      film, time: 20, ...phone, pixelRatio: 1, cover: null, tint: [255, 170, 90],
    })

  it("is asked for once on a device that has none", () => {
    const create = vi.spyOn(Lens, "create").mockReturnValue(null)
    const painter = new FusionPainter()
    for (let i = 0; i < 5; i += 1) paint(painter)
    expect(create).toHaveBeenCalledTimes(1)
  })

  it("has to be a real one, not one that the processor acts out", () => {
    paint(new FusionPainter())
    const asked = vi.mocked(HTMLCanvasElement.prototype.getContext).mock.calls.filter(([kind]) => (kind as string) === "webgl")
    expect(asked).toEqual([["webgl", expect.objectContaining({ failIfMajorPerformanceCaveat: true })]])
  })

  it("comes back after the graphics card was taken away, also when that takes a while", () => {
    let now = 1000
    vi.spyOn(performance, "now").mockImplementation(() => now)
    const [first, second] = [fakeLens(), fakeLens()]
    const create = vi.spyOn(Lens, "create").mockReturnValueOnce(first as never).mockReturnValueOnce(null)
    create.mockReturnValue(second as never)
    const painter = new FusionPainter()
    paint(painter)
    expect(first.draw).toHaveBeenCalledTimes(1)

    first.isLost = true
    written = []
    paint(painter)
    paint(painter)
    expect(first.release).toHaveBeenCalledTimes(1)
    expect(create).toHaveBeenCalledTimes(2)
    // flat in the meantime, but with the words
    expect(written.length).toBeGreaterThan(0)

    now += 1500
    paint(painter)
    expect(second.draw).toHaveBeenCalledTimes(1)
  })
})

describe("pageRegion", () => {
  const page = { width: 1000, height: 2000 }

  it("has all of the region on the page", () => {
    for (const w of [80, 333, 700, 4100]) {
      const region = { x: -30.7, y: 12.3, w, h: w * 1.7 }
      const { drawn } = pageRegion(region, page, 1.1)
      expect(drawn.x).toBeLessThanOrEqual(region.x)
      expect(drawn.y).toBeLessThanOrEqual(region.y)
      expect(drawn.x + drawn.w).toBeGreaterThanOrEqual(region.x + region.w - 1)
      expect(drawn.y + drawn.h).toBeGreaterThanOrEqual(region.y + region.h - 1)
    }
  })

  it("keeps the scale while the camera only comes a little closer", () => {
    const scales = Array.from({ length: 50 }, (_, i) => pageRegion({ x: i, y: 0, w: 700 - i, h: 1000 }, page, 1.1).scale)
    expect(new Set(scales).size).toBeLessThanOrEqual(2)
  })
})
