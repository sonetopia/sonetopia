import { t, type Message } from "@/lib/i18n"

/** The graphics card took the picture, and often the encoder too, while a video was being made. */
export const GRAPHICS_LOST: Message = "Your device's graphics restarted, which stopped the export. Please create the video again."
export const STALLED: Message = "The export stopped responding. Please create the video again."

/** Seconds that one step may take. Even a slow phone needs less than one. */
const PATIENCE = 20

/**
 * Watches over an export. An encoder that dies with the graphics card does not say so: whoever
 * waits for it waits forever, and cannot be cancelled either.
 */
export function guardExport(canvas: EventTarget, signal: AbortSignal) {
  let fail: (cause: unknown) => void = () => {}
  const broken = new Promise<never>((_, reject) => {
    fail = reject
  })
  // it can also break while nothing is being waited for; the next step then fails
  broken.catch(() => {})
  let idle = 0
  // counted instead of timed, or a laptop that wakes up would be seconds over at once
  const timer = setInterval(() => {
    idle += 1
    if (idle >= PATIENCE) fail(new Error(t(STALLED)))
  }, 1000)
  const onLost = () => fail(new Error(t(GRAPHICS_LOST)))
  const onAbort = () => fail(signal.reason)
  canvas.addEventListener("contextlost", onLost)
  signal.addEventListener("abort", onAbort)

  return {
    /** Waits for `work`, for as long as the export can still succeed. */
    step<T>(work: Promise<T>): Promise<T> {
      idle = 0
      return Promise.race([broken, work])
    },
    stop() {
      clearInterval(timer)
      canvas.removeEventListener("contextlost", onLost)
      signal.removeEventListener("abort", onAbort)
    },
  }
}
