// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest"
import { saveImportTime, usualImportTime } from "@/lib/import-times"

beforeEach(() => localStorage.clear())

it("knows nothing before the first import", () => {
  expect(usualImportTime()).toBeUndefined()
})

it("takes the middle one, so a slow import changes little", () => {
  for (const time of [9000, 8000, 95_000]) saveImportTime(time)
  expect(usualImportTime()).toBe(9000)
})

it("only looks at the last ten", () => {
  for (let index = 0; index < 10; index += 1) saveImportTime(60_000)
  for (let index = 0; index < 10; index += 1) saveImportTime(5000)
  expect(usualImportTime()).toBe(5000)
  expect(JSON.parse(localStorage.getItem("sonetopia:import-times")!)).toHaveLength(10)
})

it("survives a stored value that makes no sense", () => {
  localStorage.setItem("sonetopia:import-times", '{"a":1}')
  expect(usualImportTime()).toBeUndefined()
  localStorage.setItem("sonetopia:import-times", '["x",null,-5,7000]')
  expect(usualImportTime()).toBe(7000)
})
