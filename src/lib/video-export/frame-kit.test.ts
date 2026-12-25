import { describe, expect, it } from "vitest"
import { GRIDS, RESOLUTIONS, sizeOf, type Ratio } from "@/lib/video-export/frame-kit"

const RATIOS = Object.keys(GRIDS) as Ratio[]

describe("sizeOf", () => {
  it("stands a phone video up and lays a desktop video down", () => {
    expect(sizeOf("1080p", "9:16")).toMatchObject({ width: 1080, height: 1920 })
    expect(sizeOf("1080p", "16:9")).toMatchObject({ width: 1920, height: 1080 })
    expect(sizeOf("480p", "16:9")).toMatchObject({ width: 854, height: 480 })
  })

  it.each(RATIOS)("keeps the shape of the grid the themes draw on, in %s", (ratio) => {
    const grid = GRIDS[ratio]
    for (const { id } of RESOLUTIONS) {
      const { width, height } = sizeOf(id, ratio)
      expect(width / height).toBeCloseTo(grid.width / grid.height, 2)
      // H.264 only takes even sizes
      expect([width % 2, height % 2]).toEqual([0, 0])
    }
  })
})

describe("GRIDS", () => {
  it.each(RATIOS)("keeps what matters inside the picture, in %s", (ratio) => {
    const { top, bottom, height, width, wide } = GRIDS[ratio]
    expect(top).toBeGreaterThan(0)
    expect(bottom).toBeLessThan(height)
    expect(wide).toBe(width > height)
  })
})
