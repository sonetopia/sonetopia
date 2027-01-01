import type { Message } from "@/lib/i18n"

export type ShortcutAction =
  | "play-pause"
  | "seek-back"
  | "seek-forward"
  | "previous"
  | "next"
  | "shuffle"
  | "repeat"
  | "now-playing"
  | "queue"
  | "lyrics"
  | "animated"
  | "help"

export type ShortcutGroup = Extract<Message, "Playback" | "Open" | "Animated lyrics" | "General">

export type ShortcutInfo = {
  label: Message
  group: ShortcutGroup
  /** Alternatives; each one is a chord of key caps. "Mod" is Ctrl, or Command on a Mac. */
  keys: string[][]
}

/** What the help dialog lists. The animated-lyrics ones only work while that panel is open. */
export const SHORTCUTS: ShortcutInfo[] = [
  { group: "Playback", label: "Play / pause", keys: [["Space"], ["K"]] },
  { group: "Playback", label: "Seek back / forward 5s", keys: [["←"], ["→"]] },
  { group: "Playback", label: "Previous / next track", keys: [["J"], ["L"]] },
  { group: "Playback", label: "Shuffle", keys: [["S"]] },
  { group: "Playback", label: "Repeat", keys: [["R"]] },
  { group: "Open", label: "Now playing", keys: [["N"]] },
  { group: "Open", label: "Queue", keys: [["Q"]] },
  { group: "Open", label: "Lyrics", keys: [["Y"]] },
  { group: "Open", label: "Animated lyrics", keys: [["A"]] },
  { group: "Animated lyrics", label: "Previous / next theme", keys: [["["], ["]"]] },
  { group: "Animated lyrics", label: "Fullscreen", keys: [["F"]] },
  { group: "General", label: "Keyboard shortcuts", keys: [["Mod", "/"]] },
]

export const SHORTCUT_GROUPS: ShortcutGroup[] = ["Playback", "Open", "Animated lyrics", "General"]

const KEY_ACTIONS: Record<string, ShortcutAction> = {
  " ": "play-pause",
  k: "play-pause",
  ArrowLeft: "seek-back",
  ArrowRight: "seek-forward",
  j: "previous",
  l: "next",
  s: "shuffle",
  r: "repeat",
  n: "now-playing",
  q: "queue",
  y: "lyrics",
  a: "animated",
}

type KeyEventLike = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey">

/** The action a key press stands for, before looking at where it happened; null if it is not ours. */
export function shortcutAction(event: KeyEventLike): ShortcutAction | null {
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key === "/") return "help"
  if (event.ctrlKey || event.metaKey || event.altKey) return null
  return KEY_ACTIONS[event.key] ?? KEY_ACTIONS[event.key.toLowerCase()] ?? null
}

// Fields that read every key themselves.
const TYPING = [
  'input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"])',
  "textarea",
  "select",
  '[contenteditable=""]',
  '[contenteditable="true"]',
].join(",")

// Widgets that use the arrow keys themselves.
const ARROWS = [
  'input[type="range"]',
  '[role="slider"]',
  '[role="menu"]',
  '[role="listbox"]',
  '[role="radiogroup"]',
  '[role="combobox"]',
  '[role="spinbutton"]',
].join(",")

// Things Space presses.
const SPACE = [
  "button",
  "a[href]",
  "summary",
  '[role="button"]',
  '[role="checkbox"]',
  '[role="switch"]',
  '[role="menuitem"]',
  '[role="tab"]',
  '[role="listbox"]',
].join(",")

/** True when the focused element needs this key for itself, so the shortcut must stay out of its way. */
export function targetOwnsKey(event: Pick<KeyboardEvent, "key">, target: Element | null): boolean {
  if (!target) return false
  if (target.closest(TYPING)) return true
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") return target.closest(ARROWS) !== null
  if (event.key === " ") return target.closest(SPACE) !== null
  return false
}

/** A dialog or menu is open; it owns the keyboard. Toasts also say "dialog", so they are left out. */
export function hasOpenOverlay(): boolean {
  return (
    document.querySelector(
      '[role="dialog"]:not([data-slot="toast"]), [role="alertdialog"]:not([data-slot="toast"]), [role="menu"]'
    ) !== null
  )
}

export function isMacLike() {
  return typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform)
}

/** The key cap text for a shortcut part; "Mod" depends on the platform. */
export function keyLabel(key: string) {
  return key === "Mod" ? (isMacLike() ? "⌘" : "Ctrl") : key
}
