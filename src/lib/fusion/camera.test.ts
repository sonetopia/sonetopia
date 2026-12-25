import { describe, expect, it } from "vitest"
import {
  blend,
  carry,
  cropFor,
  invert,
  lookThrough,
  multiply,
  project,
  regionOf,
  viewOf,
  type Pose,
} from "@/lib/fusion/camera"

const phone = { width: 390, height: 844 }
const straight: Pose = { x: 100, y: 200, span: 780, yaw: 0, pitch: 0, roll: 0 }
const tilted: Pose = { ...straight, yaw: 0.3, pitch: -0.15, roll: 0.05 }

describe("lookThrough", () => {
  it("has the target in the middle, and the span across the picture", () => {
    const look = lookThrough(straight, phone, 0.4)
    const [x, y] = project(look, 100, 200)
    expect(x).toBeCloseTo(0.5)
    expect(y).toBeCloseTo(0.4)
    expect(project(look, 100 - 390, 200)[0]).toBeCloseTo(0)
    expect(project(look, 100 + 390, 200)[0]).toBeCloseTo(1)
  })

  it("shows the side that is turned away smaller", () => {
    const look = lookThrough(tilted, phone)
    const [left] = project(look, 0, 200)
    const [right] = project(look, 200, 200)
    expect(Math.abs(0.5 - left)).not.toBeCloseTo(Math.abs(right - 0.5), 3)
    expect(project(look, 100, 200)[0]).toBeCloseTo(0.5)
  })

  it("can be undone", () => {
    const look = lookThrough(tilted, phone)
    const nothing = multiply(look, invert(look))
    nothing.forEach((part, index) => expect(part / nothing[8]).toBeCloseTo(index % 4 === 0 ? 1 : 0))
  })
})

describe("regionOf", () => {
  it("is what a straight camera sees, and more for a tilted one", () => {
    const seen = regionOf([invert(lookThrough(straight, phone))])
    const view = viewOf(straight, phone)
    for (const side of ["x", "y", "w", "h"] as const) expect(seen[side]).toBeCloseTo(view[side])
    expect(regionOf([invert(lookThrough(tilted, phone))]).h).toBeGreaterThan(view.h)
  })
})

describe("blend", () => {
  const near: Pose = { ...straight, x: 1000, y: 0, span: 50 }

  it("starts and ends where it should", () => {
    expect(blend(straight, near, 0)).toEqual(straight)
    expect(blend(straight, near, 1)).toEqual(near)
  })

  it("keeps one point where it is while it zooms", () => {
    // the point that is as far across the picture for both
    const fixed = (straight.x / straight.span - near.x / near.span) / (1 / straight.span - 1 / near.span)
    const across = ({ x, span }: Pose) => (fixed - x) / span
    for (const t of [0.2, 0.5, 0.8]) expect(across(blend(straight, near, t))).toBeCloseTo(across(straight))
  })
})

describe("a picture of another scene", () => {
  it("shows the same when the camera looks at it from outside", () => {
    const box = { x: 5000, y: 300, w: 400, h: 300 }
    const crop = cropFor(box, viewOf(straight, phone))
    expect(crop.w / crop.h).toBeCloseTo(box.w / box.h)
    const outside = carry(tilted, crop, box)
    const point = [crop.x + crop.w * 0.3, crop.y + crop.h * 0.6] as const
    const placed = [box.x + box.w * 0.3, box.y + box.h * 0.6] as const
    const [x, y] = project(lookThrough(tilted, phone), ...point)
    const [ox, oy] = project(lookThrough(outside, phone), ...placed)
    expect(ox).toBeCloseTo(x)
    expect(oy).toBeCloseTo(y)
  })
})
