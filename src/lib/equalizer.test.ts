// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  bandLabel,
  EQ_BANDS,
  EQ_PRESETS,
  loadEqualizer,
  normalizeGains,
  preampFor,
  presetOf,
  saveEqualizer,
} from "@/lib/equalizer"

beforeEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe("equalizer settings", () => {
  it("repairs stored gains", () => {
    expect(normalizeGains([99, -99, "x", 2])).toEqual([12, -12, 0, 2, 0])
    expect(normalizeGains(null)).toEqual([0, 0, 0, 0, 0])
  })

  it("is off by default and when the browser cannot do it", () => {
    expect(loadEqualizer().enabled).toBe(false)
    saveEqualizer({ enabled: true, gains: [1, 2, 3, 4, 5] })
    expect(loadEqualizer()).toEqual({ enabled: false, gains: [1, 2, 3, 4, 5] })
    vi.stubGlobal("AudioContext", class {})
    expect(loadEqualizer().enabled).toBe(true)
  })

  it("names presets", () => {
    for (const preset of EQ_PRESETS) {
      expect(preset.gains).toHaveLength(EQ_BANDS.length)
      expect(presetOf(preset.gains)).toBe(preset.id)
    }
    expect(presetOf([1, 0, 0, 0, 0])).toBe("custom")
  })

  it("lowers the volume only when something is boosted", () => {
    expect(preampFor(2)).toBe(0.5)
    expect(preampFor(0.5)).toBe(1)
  })

  it("labels bands", () => expect(EQ_BANDS.map(bandLabel)).toContain("3.6 kHz"))
})
