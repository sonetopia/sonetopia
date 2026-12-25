// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import { hasOpenOverlay, shortcutAction, targetOwnsKey } from "@/lib/shortcuts"

const press = (key: string, modifiers: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } = {}) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...modifiers,
})

describe("shortcutAction", () => {
  it("maps plain keys, whatever their case", () => {
    expect(shortcutAction(press(" "))).toBe("play-pause")
    expect(shortcutAction(press("k"))).toBe("play-pause")
    expect(shortcutAction(press("K"))).toBe("play-pause")
    expect(shortcutAction(press("ArrowRight"))).toBe("seek-forward")
    expect(shortcutAction(press("n"))).toBe("now-playing")
    expect(shortcutAction(press("a"))).toBe("animated")
    expect(shortcutAction(press("y"))).toBe("lyrics")
    expect(shortcutAction(press("q"))).toBe("queue")
  })

  it("opens the help with Ctrl or Command and a slash", () => {
    expect(shortcutAction(press("/", { ctrlKey: true }))).toBe("help")
    expect(shortcutAction(press("/", { metaKey: true }))).toBe("help")
    expect(shortcutAction(press("/"))).toBeNull()
  })

  it("leaves browser chords alone", () => {
    expect(shortcutAction(press("a", { ctrlKey: true }))).toBeNull()
    expect(shortcutAction(press("r", { metaKey: true }))).toBeNull()
    expect(shortcutAction(press("ArrowLeft", { altKey: true }))).toBeNull()
  })

  it("ignores keys that are not shortcuts", () => {
    expect(shortcutAction(press("x"))).toBeNull()
    expect(shortcutAction(press("Enter"))).toBeNull()
  })
})

function element(html: string) {
  const host = document.createElement("div")
  host.innerHTML = html
  document.body.append(host)
  return host.firstElementChild as Element
}

afterEach(() => {
  document.body.innerHTML = ""
})

describe("targetOwnsKey", () => {
  it("lets typing fields keep every key", () => {
    expect(targetOwnsKey(press("k"), element('<input type="text">'))).toBe(true)
    expect(targetOwnsKey(press(" "), element("<textarea></textarea>"))).toBe(true)
    expect(targetOwnsKey(press("ArrowLeft"), element('<input type="search">'))).toBe(true)
  })

  it("keeps Space for buttons but not letters", () => {
    const button = element("<button>Play</button>")
    expect(targetOwnsKey(press(" "), button)).toBe(true)
    expect(targetOwnsKey(press("k"), button)).toBe(false)
  })

  it("keeps the arrows for sliders but not Space", () => {
    const slider = element('<div role="slider" tabindex="0"></div>')
    expect(targetOwnsKey(press("ArrowRight"), slider)).toBe(true)
    expect(targetOwnsKey(press(" "), slider)).toBe(false)
    expect(targetOwnsKey(press("k"), slider)).toBe(false)
  })

  it("does not get in the way of the page body", () => {
    expect(targetOwnsKey(press(" "), document.body)).toBe(false)
    expect(targetOwnsKey(press("ArrowLeft"), null)).toBe(false)
  })
})

describe("hasOpenOverlay", () => {
  it("sees dialogs and menus but not toasts", () => {
    element('<div role="dialog" data-slot="toast"></div>')
    expect(hasOpenOverlay()).toBe(false)
    element('<div role="dialog"></div>')
    expect(hasOpenOverlay()).toBe(true)
  })

  it("sees an open menu", () => {
    element('<div role="menu"></div>')
    expect(hasOpenOverlay()).toBe(true)
  })
})
