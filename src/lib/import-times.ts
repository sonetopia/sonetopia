import { loadJSON, saveJSON } from "@/lib/persist"

const IMPORT_TIMES_KEY = "sonetopia:import-times"
const KEPT = 10

function loadTimes(): number[] {
  const times = loadJSON<unknown>(IMPORT_TIMES_KEY, [])
  return Array.isArray(times) ? times.filter((time) => Number.isFinite(time) && time > 0) : []
}

/** Remembers how long an import took in this browser, in milliseconds. */
export function saveImportTime(time: number) {
  saveJSON(IMPORT_TIMES_KEY, [...loadTimes(), Math.round(time)].slice(-KEPT))
}

/** The middle one of the last imports, so a single slow one changes little. Unknown before the first. */
export function usualImportTime(): number | undefined {
  const times = loadTimes().sort((a, b) => a - b)
  return times[Math.floor(times.length / 2)]
}
