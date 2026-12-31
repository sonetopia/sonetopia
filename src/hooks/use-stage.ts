import { useEffect, useState, useSyncExternalStore, type RefObject } from "react"
import { useStageWindow } from "@/lib/stage-window"

/** The size of an element, kept up to date; null until it has been measured. */
export function useSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  const view = useStageWindow()
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new view.ResizeObserver(() =>
      setSize({ width: element.clientWidth, height: element.clientHeight })
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref, view])
  return size
}

/**
 * Goes up when a canvas has to be drawn again although nothing changed: a phone can take the
 * graphics card from a page in the background, and the canvas comes back empty.
 */
export function useRestored(ref: RefObject<HTMLCanvasElement | null>) {
  const [count, setCount] = useState(0)
  const view = useStageWindow()
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let request = 0
    const onRestored = () => {
      // the canvases that are not on the page come back right after this one
      view.cancelAnimationFrame(request)
      request = view.requestAnimationFrame(() => setCount((before) => before + 1))
    }
    canvas.addEventListener("contextrestored", onRestored)
    return () => {
      view.cancelAnimationFrame(request)
      canvas.removeEventListener("contextrestored", onRestored)
    }
  }, [ref, view])
  return count
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)")
const subscribe = (onChange: () => void) => {
  const query = reducedMotion()
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}

/** Whether the person asked their device for less motion. */
export const useReducedMotion = () => useSyncExternalStore(subscribe, () => reducedMotion().matches)
