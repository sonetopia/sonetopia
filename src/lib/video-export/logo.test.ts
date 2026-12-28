// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { ANIMATED_THEMES } from "@/lib/animated-lyrics"
import type { LyricLine } from "@/lib/lyrics"
import { drawFrame, hasWatermark, releaseFrames } from "@/lib/video-export/frames"

const logo = new Image()
/** The logo, and the canvases that hold a tinted copy of it; those are kept from one frame to the next. */
const marks = new Set<unknown>([logo])
let screen: HTMLCanvasElement
let written: string[]
let logos: number
/** Strokes of the painting on the wall, which is the logo by hand. */
let strokes: number

beforeEach(() => {
  written = []
  logos = 0
  strokes = 0
  vi.stubGlobal("Path2D", class {})
  const contexts = new WeakMap<HTMLCanvasElement, unknown>()
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement, kind: string) {
    if (kind !== "2d") return null as never
    const known = contexts.get(this)
    if (known) return known as never
    const gradient = { addColorStop: () => {} }
    const own: Record<string, unknown> = {
      canvas: this,
      globalAlpha: 1,
      measureText: (text: string) => ({ width: text.length * 12 }),
      createRadialGradient: () => gradient,
      createLinearGradient: () => gradient,
      fillText: (text: string) => written.push(text),
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      drawImage: (image: unknown) => {
        if (!marks.has(image)) return
        logos += 1
        if (this !== screen) marks.add(this)
      },
      stroke: (path?: unknown) => {
        if (path) strokes += 1
      },
    }
    const ctx = new Proxy(own, { get: (target, key: string) => target[key] ?? (() => {}) })
    contexts.set(this, ctx)
    return ctx as never
  })
})
afterEach(() => {
  releaseFrames()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const lines: LyricLine[] = Array.from({ length: 8 }, (_, i) => ({ time: 3 + i * 3, text: `kata ke ${i}` }))

function film(theme: (typeof ANIMATED_THEMES)[number]["id"], ratio: "9:16" | "16:9", showLogo: boolean) {
  screen = document.createElement("canvas")
  Object.assign(screen, ratio === "9:16" ? { width: 720, height: 1280 } : { width: 1280, height: 720 })
  const ctx = screen.getContext("2d")!
  for (let time = 0; time < 30; time += 1.3) {
    drawFrame(ctx, {
      theme, ratio, lines, time, showLogo, duration: 30, title: "Senja", artist: "Malam", seed: 3, dark: true,
      assets: { art: null, logo, cover: null },
    })
  }
}

for (const { id } of ANIMATED_THEMES) {
  for (const ratio of ["9:16", "16:9"] as const) {
    it(`${id} in ${ratio} ${hasWatermark(id) ? "only has the logo when asked for" : "always has the logo"}`, () => {
      film(id, ratio, false)
      expect(logos + strokes > 0).toBe(!hasWatermark(id))
      if (id === "cinematic") expect(written).not.toContain("Sonetopia")

      logos = strokes = 0
      film(id, ratio, true)
      expect(logos + strokes).toBeGreaterThan(0)
    })
  }
}
