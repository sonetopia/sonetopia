import { afterEach, describe, expect, it, vi } from "vitest"
import { canExportVideo, promoStudioInMenu } from "@/lib/features"

const admin = { isAdmin: true }
const listener = { isAdmin: false }

afterEach(() => vi.unstubAllEnvs())

describe("canExportVideo", () => {
  it.each([undefined, "", "admin", "true", "every one"])("is for administrators only with %j", (setting) => {
    vi.stubEnv("VITE_VIDEO_EXPORT", setting)
    expect(canExportVideo(admin)).toBe(true)
    expect(canExportVideo(listener)).toBe(false)
    expect(canExportVideo({ isAdmin: null })).toBe(false)
    expect(canExportVideo(null)).toBe(false)
  })

  it.each(["everyone", " Everyone "])("is for all with %j", (setting) => {
    vi.stubEnv("VITE_VIDEO_EXPORT", setting)
    expect(canExportVideo(listener)).toBe(true)
    expect(canExportVideo(null)).toBe(true)
  })
})

it.each([
  ["show", true],
  [" Show ", true],
  ["hide", false],
  ["", false],
  [undefined, false],
])("shows the promo studio in the menu for %j: %s", (setting, shown) => {
  vi.stubEnv("VITE_PROMO_STUDIO", setting)
  expect(promoStudioInMenu()).toBe(shown)
})
