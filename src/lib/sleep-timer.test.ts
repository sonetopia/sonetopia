import { describe, expect, it } from "vitest"
import { clockInputValue, describeMinutes, minutesUntil, nextClockTime } from "@/lib/sleep-timer"

const at = (hours: number, minutes: number, seconds = 0) =>
  new Date(2026, 11, 15, hours, minutes, seconds)

describe("nextClockTime", () => {
  it("picks later today when the time is still ahead", () => {
    expect(nextClockTime("23:30", at(22, 0))).toEqual(at(23, 30))
  })

  it("rolls over to tomorrow when the time has passed or is now", () => {
    expect(nextClockTime("01:00", at(22, 0))?.getDate()).toBe(16)
    expect(nextClockTime("22:00", at(22, 0))?.getDate()).toBe(16)
  })

  it("rejects malformed times", () => {
    expect(nextClockTime("", at(22, 0))).toBeNull()
    expect(nextClockTime("24:00", at(22, 0))).toBeNull()
    expect(nextClockTime("10:75", at(22, 0))).toBeNull()
  })
})

describe("minutesUntil", () => {
  it("counts to the exact minute boundary", () => {
    expect(minutesUntil("23:00", at(22, 30, 30))).toBeCloseTo(29.5)
  })
})

describe("clockInputValue", () => {
  it("rounds up to five minutes", () => {
    expect(clockInputValue(at(22, 1), 60)).toBe("23:05")
    expect(clockInputValue(at(22, 0), 60)).toBe("23:00")
    expect(clockInputValue(at(23, 58), 0)).toBe("00:00")
  })
})

describe("describeMinutes", () => {
  it("reads naturally", () => {
    expect(describeMinutes(0.4)).toBe("less than a minute")
    expect(describeMinutes(45)).toBe("45 min")
    expect(describeMinutes(60)).toBe("1 hr")
    expect(describeMinutes(65)).toBe("1 hr 5 min")
  })
})
