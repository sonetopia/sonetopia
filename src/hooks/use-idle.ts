import { useEffect, useState, type RefObject } from "react"

/** Pointer jitter below this distance (px) doesn't count as activity. */
const POINTER_WAKE_DISTANCE = 4

/**
 * True once there has been no input for `delay` ms. Only counts while `enabled`; turning it
 * off (paused, a menu open) reports "not idle" straight away, and the countdown restarts
 * from zero when it comes back on.
 *
 * When `targetRef` is provided, pointer and wheel activity are scoped to that element so
 * moving the cursor elsewhere (e.g. a sibling lyrics panel) does not wake the target UI.
 */
export function useIdle(
  enabled: boolean,
  delay: number,
  targetRef?: RefObject<HTMLElement | null>
) {
  const [idle, setIdle] = useState(false)
  const [wasEnabled, setWasEnabled] = useState(enabled)

  // Adjusting state during render, so a new countdown never starts already expired.
  if (wasEnabled !== enabled) {
    setWasEnabled(enabled)
    setIdle(false)
  }

  useEffect(() => {
    if (!enabled) return
    const scoped = targetRef?.current ?? null
    const pointerTarget: EventTarget = scoped ?? document

    let timer = window.setTimeout(() => setIdle(true), delay)
    let lastX = NaN
    let lastY = NaN

    const wake = () => {
      setIdle(false)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setIdle(true), delay)
    }
    const onPointerMove = (event: Event) => {
      const pointer = event as PointerEvent
      // Hiding UI under a still cursor makes browsers report a tiny synthetic move. Ignore
      // it, or whatever just hid would reappear immediately.
      // The first event only records where the pointer is; it can't be a "move" yet.
      const moved = Math.hypot(pointer.clientX - lastX, pointer.clientY - lastY)
      lastX = pointer.clientX
      lastY = pointer.clientY
      if (moved >= POINTER_WAKE_DISTANCE) wake()
    }
    const onPointerLeave = () => {
      // Reset cursor baseline so re-entering later wakes cleanly on real movement.
      lastX = NaN
      lastY = NaN
    }
    const onKeyDown = (event: KeyboardEvent) => {
      // Media shortcuts act silently; only Tab wakes the UI so keyboard focus can reach it.
      if (event.key === "Tab") wake()
    }

    pointerTarget.addEventListener("pointermove", onPointerMove, { passive: true })
    pointerTarget.addEventListener("pointerdown", wake, { passive: true })
    pointerTarget.addEventListener("wheel", wake, { passive: true })
    if (scoped) {
      scoped.addEventListener("pointerleave", onPointerLeave, { passive: true })
    }
    document.addEventListener("keydown", onKeyDown)

    return () => {
      window.clearTimeout(timer)
      pointerTarget.removeEventListener("pointermove", onPointerMove)
      pointerTarget.removeEventListener("pointerdown", wake)
      pointerTarget.removeEventListener("wheel", wake)
      if (scoped) {
        scoped.removeEventListener("pointerleave", onPointerLeave)
      }
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [enabled, delay, targetRef])

  return enabled && idle
}
