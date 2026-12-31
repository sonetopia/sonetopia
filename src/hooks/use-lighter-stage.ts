import { useEffect, useRef, useState } from "react"
import { FrameWatch } from "@/lib/frame-watch"
import { hasOpenOverlay } from "@/lib/shortcuts"
import { useStageWindow } from "@/lib/stage-window"

/** Pixels per side of the lighter picture. Everything still moves; it is only less sharp. */
export const LIGHTER_SCALE = 0.6

/** Kept until the page is loaded again: a device does not become faster with the next song. */
let isLighter = false
let hasReported = false

/**
 * Whether a theme has to draw a lighter picture because the device cannot keep up. If that is not
 * enough either, `onStillSlow` is called, once. The music is never touched.
 */
export function useLighterStage(isWatching: boolean, onStillSlow: () => void) {
  const [lighter, setLighter] = useState(isLighter)
  const report = useRef(onStillSlow)
  const view = useStageWindow()
  useEffect(() => {
    report.current = onStillSlow
  }, [onStillSlow])

  useEffect(() => {
    if (!isWatching || (lighter && hasReported)) return
    const watch = new FrameWatch()
    let frame = 0
    const step = (now: number) => {
      // an open dialog can be busy itself, above all the one that makes a video
      if (hasOpenOverlay()) watch.restart()
      else if (watch.tick(now)) {
        if (lighter) {
          hasReported = true
          report.current()
        } else {
          isLighter = true
          setLighter(true)
        }
        return
      }
      frame = view.requestAnimationFrame(step)
    }
    frame = view.requestAnimationFrame(step)
    return () => view.cancelAnimationFrame(frame)
  }, [isWatching, lighter, view])

  return lighter
}
