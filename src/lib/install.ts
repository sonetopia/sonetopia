import { useSyncExternalStore } from "react"

/** Chromium's install event; not part of the DOM typings. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

/** Which manual steps to show when the browser gives no install prompt of its own. */
export type InstallGuide = "ios" | "android" | "mac-safari" | "desktop"

/** Returns null when this browser has no way to install a web app. */
export function installGuideFor(userAgent: string, maxTouchPoints: number): InstallGuide | null {
  // iPadOS reports itself as a Mac; only the touch screen gives it away.
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) {
    return "ios"
  }
  if (/Android/.test(userAgent)) return "android"
  if (/Chrome|Chromium|Edg\//.test(userAgent)) return "desktop"
  if (/Macintosh/.test(userAgent) && /Safari/.test(userAgent) && !/Firefox/.test(userAgent)) {
    return "mac-safari"
  }
  return null
}

function isStandalone() {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

let promptEvent: InstallPromptEvent | null = null
let installed = false
let helpOpen = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((listener) => listener())
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

window.addEventListener("beforeinstallprompt", (event) => {
  // keep the browser's own banner away; our button triggers the prompt instead
  event.preventDefault()
  promptEvent = event as InstallPromptEvent
  emit()
})
window.addEventListener("appinstalled", () => {
  installed = true
  promptEvent = null
  helpOpen = false
  emit()
})

export function setInstallHelpOpen(open: boolean) {
  helpOpen = open
  emit()
}

/** Shows the native prompt where there is one, otherwise the manual steps. */
export async function requestInstall() {
  const event = promptEvent
  if (!event) {
    setInstallHelpOpen(true)
    return
  }
  // a prompt event can only be used once
  promptEvent = null
  await event.prompt()
  await event.userChoice
  emit()
}

export function useInstall() {
  const available = useSyncExternalStore(subscribe, () => {
    if (installed || isStandalone()) return false
    return Boolean(promptEvent) || installGuideFor(navigator.userAgent, navigator.maxTouchPoints) !== null
  })
  const open = useSyncExternalStore(subscribe, () => helpOpen)
  return { available, helpOpen: open }
}
