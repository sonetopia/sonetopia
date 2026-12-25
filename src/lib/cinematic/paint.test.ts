// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CinematicPainter } from "@/lib/cinematic/paint"
import { buildScene, columnsFor } from "@/lib/cinematic/scene"

const view = { width: 390, height: 700 }
const words = "senja kota hujan lampu jalan pulang never leave the light on tonight".split(" ")
const lyrics = Array.from({ length: 40 }, (_, i) => ({
  time: 6 + i * 4,
  text: Array.from({ length: 3 + (i % 5) }, (_, k) => words[(i * 5 + k * 3) % words.length]).join(" "),
}))
const scene = buildScene(
  lyrics,
  { title: "Senja", artist: "Malam", duration: 190 },
  columnsFor(view.width, view.height)
)

/** Canvases that remember whether they have been drawn from since they were last written on. */
let used: Set<HTMLCanvasElement>
let canvases: Set<HTMLCanvasElement>
/** Times a letter was written on a page that was in use, which costs a copy of the page. */
let copies: number
/** Pictures meant to fill a canvas that were drawn while it was still scaled for something else. */
let misplaced: number

beforeEach(() => {
  used = new Set()
  canvases = new Set()
  copies = 0
  misplaced = 0
  const contexts = new WeakMap<HTMLCanvasElement, unknown>()
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    canvases.add(this)
    const known = contexts.get(this)
    if (known) return known as never
    const gradient = { addColorStop: () => {} }
    let transform = [1, 0, 0, 1, 0, 0]
    const own: Record<string, unknown> = {
      canvas: this,
      measureText: (text: string) => ({ width: text.length * 40 }),
      createRadialGradient: () => gradient,
      createPattern: () => ({}),
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      setTransform: (...to: number[]) => {
        transform = to
      },
      drawImage: (from: HTMLCanvasElement, ...at: number[]) => {
        used.add(from)
        const fills = at.join() === [0, 0, this.width, this.height].join()
        if (fills && transform.join() !== "1,0,0,1,0,0") misplaced += 1
      },
      fillText: () => {
        if (used.delete(this)) copies += 1
      },
    }
    const ctx = new Proxy(own, { get: (target, key: string) => target[key] ?? (() => {}) })
    contexts.set(this, ctx)
    return ctx as never
  })
})
afterEach(() => vi.restoreAllMocks())

const paintAt = (painter: CinematicPainter, time: number, film = scene) => {
  const ctx = document.createElement("canvas").getContext("2d")!
  painter.paint(ctx, { scene: film, time, ...view, pixelRatio: 2, lamp: [255, 170, 90] })
}

describe("CinematicPainter", () => {
  it("has the letters ready before it uses them, wherever the song starts", () => {
    for (const time of [0, 80, 189]) {
      copies = 0
      paintAt(new CinematicPainter(), time)
      expect(copies).toBe(0)
    }
  })

  it("hardly ever adds letters to a page in use while the song plays", () => {
    const painter = new CinematicPainter()
    for (let time = 0; time < 190; time += 0.5) paintAt(painter, time)
    // one by one, these would be hundreds
    expect(copies).toBeLessThan(30)
  })

  it("lays what covers the picture over all of it, whatever the pixel ratio", () => {
    paintAt(new CinematicPainter(), 80)
    expect(misplaced).toBe(0)
  })

  it("has every digit ready that a pause counts down with", () => {
    const pause = [{ time: 5, text: "senja" }, { time: 8, text: "" }, { time: 30, text: "pulang" }]
    const film = buildScene(pause, { title: "Senja", artist: "Malam", duration: 60 }, columnsFor(view.width, view.height))
    const painter = new CinematicPainter()
    paintAt(painter, 9, film)
    copies = 0
    for (let time = 9.5; time < 29; time += 1) paintAt(painter, time, film)
    expect(copies).toBe(0)
  })

  it("draws everything again after the graphics card was taken away", () => {
    const painter = new CinematicPainter()
    paintAt(painter, 80)
    const own = [...canvases].filter((canvas) => used.has(canvas))
    own.forEach((canvas) => canvas.dispatchEvent(new Event("contextlost")))
    used.clear()
    paintAt(painter, 80)
    // the old ones came back empty, so none of them may be used
    expect(used.size).toBeGreaterThan(5)
    expect(own.some((canvas) => used.has(canvas))).toBe(false)
    // and only once
    const now = canvases.size
    paintAt(painter, 80)
    expect(canvases.size).toBe(now + 1)
  })

  it("gives its memory back, and can start again", () => {
    const painter = new CinematicPainter()
    paintAt(painter, 80)
    const own = [...canvases].filter((canvas) => used.has(canvas))
    expect(own.length).toBeGreaterThan(5)
    painter.release()
    expect(own.every((canvas) => canvas.width === 0)).toBe(true)
    copies = 0
    paintAt(painter, 80)
    expect(copies).toBe(0)
  })
})
