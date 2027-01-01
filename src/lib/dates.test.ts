import { expect, it } from "vitest"
import { formatDate, formatDateTime } from "@/lib/dates"

it("writes dates as DD/MM/YYYY", () => {
  const date = new Date(2026, 2, 5, 7, 4)
  expect(formatDate(date)).toBe("05/03/2026")
  expect(formatDateTime(date.toISOString())).toBe("05/03/2026 07:04")
  expect(formatDate(null)).toBeNull()
  expect(formatDateTime("nonsense")).toBeNull()
})
