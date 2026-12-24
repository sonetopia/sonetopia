import { describe, expect, it } from "vitest"
import { lampColor } from "@/lib/cinematic/lamp"

const cover = (r: number, g: number, b: number) =>
  Array.from({ length: 40 }, () => [r, g, b, 255]).flat()

describe("lampColor", () => {
  it("is orange without a cover", () => {
    const [r, g, b] = lampColor([])
    expect(r).toBe(255)
    expect(g).toBeGreaterThan(b)
    expect(g).toBeLessThan(190)
  })

  it("keeps the hue of the cover, at full brightness", () => {
    const [r, g, b] = lampColor(cover(20, 70, 60))
    expect(g).toBeCloseTo(255)
    expect(b).toBeGreaterThan(r)
  })

  it("gives light even for a deep blue, a grey or a black cover", () => {
    const [r, , b] = lampColor(cover(10, 12, 90))
    expect(b).toBeCloseTo(255)
    expect(r).toBeGreaterThan(80)
    for (const grey of [lampColor(cover(0, 0, 0)), lampColor(cover(90, 90, 90))]) {
      expect(Math.min(...grey)).toBeGreaterThan(240)
    }
  })
})
