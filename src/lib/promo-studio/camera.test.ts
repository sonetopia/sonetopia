import { describe, expect, it } from "vitest"
import { DEFAULT_SEARCH_CONFIG, searchCameraAt } from "@/lib/promo-studio/scene-search"
import { DEFAULT_UPLOAD_CONFIG, uploadCameraAt } from "@/lib/promo-studio/scene-upload"
import { MAX_TOAST_ZOOM } from "@/lib/promo-studio/ui-primitives"
import { VIEW_W, type CameraState } from "@/lib/promo-studio/palette"

const FPS = 60

function sample(fn: (t: number) => CameraState, duration: number) {
  const out: CameraState[] = []
  for (let i = 0; i <= duration * FPS; i++) out.push(fn(i / FPS))
  return out
}

/** Largest frame-to-frame change in per-frame velocity (a "pop" if large). */
function maxVelocityJump(cams: CameraState[], pick: (c: CameraState) => number) {
  let worst = 0
  for (let i = 2; i < cams.length; i++) {
    const v1 = pick(cams[i]) - pick(cams[i - 1])
    const v0 = pick(cams[i - 1]) - pick(cams[i - 2])
    worst = Math.max(worst, Math.abs(v1 - v0))
  }
  return worst
}

describe("promo camera motion", () => {
  const scenes = [
    ["search", (t: number) => searchCameraAt(t, DEFAULT_SEARCH_CONFIG), DEFAULT_SEARCH_CONFIG.totalDuration],
    ["upload", (t: number) => uploadCameraAt(t, DEFAULT_UPLOAD_CONFIG), DEFAULT_UPLOAD_CONFIG.totalDuration],
  ] as const

  for (const [name, fn, duration] of scenes) {
    it(`${name}: no position or zoom pops between frames`, () => {
      const cams = sample(fn, duration)
      // Spring output is C1-continuous: per-frame acceleration stays small
      expect(maxVelocityJump(cams, (c) => c.cx)).toBeLessThan(0.35)
      expect(maxVelocityJump(cams, (c) => c.cy)).toBeLessThan(0.35)
      expect(maxVelocityJump(cams, (c) => Math.log(c.zoom))).toBeLessThan(0.0006)
    })

    it(`${name}: is deterministic for scrubbing`, () => {
      expect(fn(3.3)).toEqual(fn(3.3))
    })
  }

  it("search: toast stays fully inside the frame at any requested zoom", () => {
    for (const toastZoom of [1.0, 1.17, 1.6, 2.2]) {
      const cams = sample((t) => searchCameraAt(t, { ...DEFAULT_SEARCH_CONFIG, toastZoom }), 9.5)
      expect(Math.max(...cams.map((c) => c.zoom))).toBeLessThanOrEqual(MAX_TOAST_ZOOM * 1.0001)
      expect(VIEW_W / MAX_TOAST_ZOOM).toBeGreaterThan(302)
    }
  })

  it("search: final push-in never zooms back out after the toast lands", () => {
    const cams = sample((t) => searchCameraAt(t, DEFAULT_SEARCH_CONFIG), 9.5).slice(8 * FPS)
    for (let i = 1; i < cams.length; i++) {
      expect(cams[i].zoom).toBeGreaterThanOrEqual(cams[i - 1].zoom - 1e-6)
    }
  })
})
