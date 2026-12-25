import type { Brush, Measure } from "@/lib/fusion/brush"
import type { Rect } from "@/lib/fusion/camera"
import { SANS_UI } from "@/lib/fusion/scenes/scene"

/** What the apps of Microsoft Office have in common. */

export const UI = `400 $ ${SANS_UI}`
export const UI_BOLD = `600 $ ${SANS_UI}`

export const TITLE_BAR = 46
export const TABS = 40
export const RIBBON = 118
export const STATUS = 30

type Bar = {
  /** The document, and the app it is open in. */
  name: string
  tabs: readonly string[]
  color: string
  /** Of the tab that is open. */
  paper: string
  ink: string
  icon: (brush: Brush, x: number, y: number, size: number) => void
}

/** The bar with the name of the document, and the tabs below it. */
export function paintOfficeBar(brush: Brush, measure: Measure, width: number, { name, tabs, color, paper, ink, icon }: Bar) {
  if (!brush.sees(0, 0, width, TITLE_BAR + TABS)) return
  brush.box(0, 0, width, TITLE_BAR + TABS, color)
  icon(brush, 14, 9, 28)
  // save, undo, redo
  brush.frame(60, 14, 18, 18, "#ffffff", 1.8, 2)
  brush.box(64, 23, 10, 9, "#ffffff")
  brush.ring(106, 25, 7, "#ffffff", 2, Math.PI * 1.1, Math.PI * 2.4)
  brush.line([[95, 17], [99, 23], [105, 20]], "#ffffff", 2)
  brush.ring(140, 25, 7, "rgba(255,255,255,0.55)", 2, Math.PI * 0.6, Math.PI * 1.9)
  brush.line([[151, 17], [147, 23], [141, 20]], "rgba(255,255,255,0.55)", 2)
  brush.text(name, width / 2, 30, UI, 19, "#ffffff", "center")
  const right = width - 26
  brush.line([[right - 7, 16], [right + 7, 30]], "#ffffff", 1.6)
  brush.line([[right + 7, 16], [right - 7, 30]], "#ffffff", 1.6)
  brush.frame(right - 58, 16, 14, 14, "#ffffff", 1.6)
  brush.line([[right - 108, 23], [right - 94, 23]], "#ffffff", 1.6)

  let x = 14
  for (const tab of tabs) {
    const w = measure(tab, UI, 18) + 24
    if (x + w > width) break
    const isOpen = tab === "Home"
    if (isOpen) brush.box(x, TITLE_BAR + 2, w, TABS - 2, paper, [4, 4, 0, 0])
    brush.text(tab, x + w / 2, TITLE_BAR + 27, isOpen ? UI_BOLD : UI, 18, isOpen ? ink : "#ffffff", "center")
    x += w
  }
}

/** The dots around a picture that has been clicked. */
export function paintHandles(brush: Brush, { x, y, w, h }: Rect, ink: string) {
  brush.frame(x, y, w, h, ink, 1.6)
  for (const [px, py] of [[0, 0], [0.5, 0], [1, 0], [0, 0.5], [1, 0.5], [0, 1], [0.5, 1], [1, 1]]) {
    brush.circle(x + w * px, y + h * py, 7.5, ink)
    brush.circle(x + w * px, y + h * py, 6, "#ffffff")
  }
}
