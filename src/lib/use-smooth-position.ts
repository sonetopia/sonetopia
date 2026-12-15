import { useEffect, useRef, useState } from "react"

/** A `timeupdate` that lands further than this from the running estimate is treated as a seek. */
export const SEEK_SNAP_SECONDS = 0.75
/** Maximum distance the estimate may run ahead of the last real `timeupdate` (guards buffering stalls). */
export const MAX_LEAD_SECONDS = 0.85

/**
 * Smooths `<audio>`'s coarse ~4Hz `timeupdate` position with requestAnimationFrame so
 * typewriter and progress effects stay fluid at 60fps while playing.
 *
 * The estimate never runs backwards: a `timeupdate` that arrives slightly behind the
 * estimate is ignored (the estimate is already ahead of it), and only one that arrives
 * ahead of it, or a far-away one (a seek), re-anchors the clock. Going backwards by even
 * a few ms is enough to flip the active lyric line back and forth at line boundaries,
 * which replays every enter animation and reads as shaking.
 */
export function useSmoothPosition(position: number, isPlaying: boolean) {
  const [smooth, setSmooth] = useState(position)
  const latest = useRef(position)

  useEffect(() => {
    latest.current = position
  }, [position])

  useEffect(() => {
    if (!isPlaying) return

    let anchorPosition = latest.current
    let anchorTime = performance.now()
    let seen = latest.current
    let frame = 0

    const step = (now: number) => {
      const estimate = Math.min(
        anchorPosition + (now - anchorTime) / 1000,
        seen + MAX_LEAD_SECONDS
      )
      if (latest.current !== seen) {
        seen = latest.current
        const drift = seen - estimate
        if (Math.abs(drift) > SEEK_SNAP_SECONDS || drift > 0) {
          anchorPosition = seen
          anchorTime = now
        }
      }
      setSmooth(Math.min(anchorPosition + (now - anchorTime) / 1000, seen + MAX_LEAD_SECONDS))
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [isPlaying])

  // Paused, just resumed, or just seeked: the raw position is the truth.
  return isPlaying && Math.abs(smooth - position) <= MAX_LEAD_SECONDS ? smooth : position
}
