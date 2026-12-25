// @vitest-environment jsdom
import { describe, expect, it } from "vitest"
import { installGuideFor } from "@/lib/install"

const MAC_SAFARI = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15"

describe("installGuideFor", () => {
  it("picks iOS steps for iPhone and for an iPad posing as a Mac", () => {
    expect(installGuideFor("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1", 5)).toBe("ios")
    expect(installGuideFor(MAC_SAFARI, 5)).toBe("ios")
  })

  it("separates Android, desktop Chromium and Mac Safari", () => {
    expect(installGuideFor("Mozilla/5.0 (Linux; Android 15) Chrome/131.0 Mobile Safari/537.36", 5)).toBe("android")
    expect(installGuideFor("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/131.0 Safari/537.36", 0)).toBe("desktop")
    expect(installGuideFor(MAC_SAFARI, 0)).toBe("mac-safari")
  })

  it("offers nothing where installing is impossible", () => {
    expect(installGuideFor("Mozilla/5.0 (Windows NT 10.0; rv:133.0) Gecko/20100101 Firefox/133.0", 0)).toBeNull()
  })
})
