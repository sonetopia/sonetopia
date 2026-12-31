import { useSyncExternalStore, type Dispatch, type SetStateAction } from "react"
import { ANIMATED_THEMES, type AnimatedThemeId } from "@/lib/animated-lyrics"
import { loadJSON, saveJSON } from "@/lib/persist"

const THEME_STORAGE_KEY = "sonetopia:lyrics-theme"

export function isThemeId(value: unknown): value is AnimatedThemeId {
  return ANIMATED_THEMES.some((item) => item.id === value)
}

let theme: AnimatedThemeId | null = null
const listeners = new Set<() => void>()

function getTheme() {
  if (!theme) {
    const saved = loadJSON<unknown>(THEME_STORAGE_KEY, "winning-son")
    theme = isThemeId(saved) ? saved : "winning-son"
  }
  return theme
}

const setTheme: Dispatch<SetStateAction<AnimatedThemeId>> = (next) => {
  theme = typeof next === "function" ? next(getTheme()) : next
  saveJSON(THEME_STORAGE_KEY, theme)
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The animated-lyrics theme picked last: the same everywhere, and kept between visits. */
export function useAnimatedTheme() {
  return [useSyncExternalStore(subscribe, getTheme), setTheme] as const
}
