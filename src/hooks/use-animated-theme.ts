import { useEffect, useState } from "react"
import { ANIMATED_THEMES, type AnimatedThemeId } from "@/lib/animated-lyrics"
import { loadJSON, saveJSON } from "@/lib/persist"

const THEME_STORAGE_KEY = "sonetopia:lyrics-theme"

export function isThemeId(value: unknown): value is AnimatedThemeId {
  return ANIMATED_THEMES.some((item) => item.id === value)
}

/** The animated-lyrics theme picked last, kept between visits. */
export function useAnimatedTheme() {
  const [theme, setTheme] = useState<AnimatedThemeId>(() => {
    const saved = loadJSON<unknown>(THEME_STORAGE_KEY, "winning-son")
    return isThemeId(saved) ? saved : "winning-son"
  })
  useEffect(() => {
    saveJSON(THEME_STORAGE_KEY, theme)
  }, [theme])
  return [theme, setTheme] as const
}
