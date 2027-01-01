import { createElement, Fragment, useSyncExternalStore, type ReactNode } from "react"
import { id } from "@/lib/i18n/id"

export type Lang = "en" | "id"
/** An English text that has a translation; see `id.ts`. */
export type Message = keyof typeof id

type Params = Record<string, string | number>

export const LANGUAGES: { value: Lang; label: string }[] = [
  { value: "id", label: "Bahasa Indonesia" },
  { value: "en", label: "English" },
]

const LANG_KEY = "sonetopia:lang"

function initialLang(): Lang {
  try {
    const stored = localStorage.getItem(LANG_KEY)
    if (stored === "en" || stored === "id") return stored
  } catch {
    // storage disabled; follow the browser
  }
  // "in" is the old code for Indonesian that some Android browsers still send
  return /^(id|in)\b/i.test(globalThis.navigator?.language ?? "") ? "id" : "en"
}

let current = initialLang()
const listeners = new Set<() => void>()

if (typeof document !== "undefined") document.documentElement.lang = current

export function setLang(next: Lang) {
  if (next === current) return
  current = next
  document.documentElement.lang = next
  try {
    localStorage.setItem(LANG_KEY, next)
  } catch {
    // storage disabled; the choice lasts for this visit
  }
  for (const listener of listeners) listener()
}

export const getLang = () => current

/** Re-renders the component when the language changes. Call it wherever `t` is used in render. */
export function useLang(): Lang {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, getLang)
}

export function fill(text: string, params: Params) {
  return text.replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match))
}

/** The text in the chosen language. Safe outside React too. */
export function t(message: Message, params?: Params): string {
  const text = current === "id" ? id[message] : message
  return params ? fill(text, params) : text
}

/** Like `t`, for a sentence with elements inside it: each `{name}` becomes the given node. */
export function tNodes(message: Message, nodes: Record<string, ReactNode>): ReactNode[] {
  return t(message)
    .split(/\{(\w+)\}/)
    .map((part, index) => createElement(Fragment, { key: index }, index % 2 ? nodes[part] : part))
}
