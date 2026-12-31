import { useEffect, useRef, useState } from "react"
import { useStageWindow } from "@/lib/stage-window"

/** A song that is this much further back than it was has been rewound; it never does that by itself. */
const REWOUND_SECONDS = 0.3
/** Maximum distance the clock may run ahead of the last real `timeupdate` (guards buffering stalls). */
export const MAX_LEAD_SECONDS = 0.85
/** How far the clock may be ahead of the song without anyone noticing. */
const SLACK_SECONDS = 0.1
/** How much slower it runs at most to let the song catch up, and how far ahead it is by then. */
const SLOWEST = 0.7
const SLOWEST_FROM_SECONDS = 0.4

/** How fast the clock runs when it is `ahead` seconds before the song. */
function paceAt(ahead: number) {
  const excess = (ahead - SLACK_SECONDS) / (SLOWEST_FROM_SECONDS - SLACK_SECONDS)
  return 1 - (1 - SLOWEST) * Math.min(1, Math.max(0, excess))
}

/**
 * Smooths `<audio>`'s coarse ~4Hz `timeupdate` position with requestAnimationFrame so
 * typewriter and progress effects stay fluid at 60fps while playing.
 *
 * The clock never runs backwards, except for a seek. Going backwards by even a few ms is enough
 * to flip the active lyric line back and forth at line boundaries, which replays every enter
 * animation and reads as shaking. So when it is ahead of the song, which happens whenever the
 * audio takes a moment to load, it slows down until the song has caught up.
 */
export function useSmoothPosition(position: number, isPlaying: boolean) {
  const [smooth, setSmooth] = useState(position)
  const latest = useRef(position)
  const view = useStageWindow()

  useEffect(() => {
    latest.current = position
  }, [position])

  useEffect(() => {
    if (!isPlaying) return

    let clock = latest.current
    let seen = latest.current
    // every window counts from the moment it was opened, and so do its frames
    let seenAt = view.performance.now()
    let before = seenAt
    let frame = 0

    const step = (now: number) => {
      const passed = Math.max(0, now - before) / 1000
      before = now
      const isRewound = latest.current < seen - REWOUND_SECONDS
      if (latest.current !== seen) {
        seen = latest.current
        seenAt = now
      }
      if (isRewound || seen > clock) {
        clock = seen
      } else {
        const ahead = clock - (seen + (now - seenAt) / 1000)
        const next = Math.min(clock + passed * paceAt(ahead), seen + MAX_LEAD_SECONDS)
        clock = Math.max(clock, next)
      }
      setSmooth(clock)
      frame = view.requestAnimationFrame(step)
    }
    frame = view.requestAnimationFrame(step)
    return () => view.cancelAnimationFrame(frame)
  }, [isPlaying, view])

  // Paused, just resumed, or just seeked: the raw position is the truth. The margin is for
  // rounding: a clock that waits at its maximum would otherwise be in and out of it.
  return isPlaying && Math.abs(smooth - position) <= MAX_LEAD_SECONDS + 0.01 ? smooth : position
}
