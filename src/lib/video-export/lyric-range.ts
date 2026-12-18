import type { LyricLine } from "@/lib/lyrics"
import { MAX_CLIP_SECONDS, MIN_CLIP_SECONDS, type ClipRange } from "@/lib/video-export/range"

/** Where a lyric line ends: when the next one starts, or the end of the song. */
export function lineEnd(lines: LyricLine[], index: number, duration: number) {
  return Math.min(duration, Math.ceil(lines[index + 1]?.time ?? duration))
}

const isSung = (line: LyricLine | undefined) => Boolean(line && line.text.trim() !== "")

/** The lines of a clip, by index: all of them from `first` to `last`, with no gap. */
export type Selection = { first: number; last: number }

/** The clip a selection makes: from where its first line starts to where its last line ends. */
export function rangeOf(lines: LyricLine[], { first, last }: Selection, duration: number): ClipRange {
  const whole = Math.floor(duration)
  const start = Math.min(whole, Math.max(0, Math.floor(lines[first].time)))
  const end = Math.min(whole, lineEnd(lines, last, duration), start + MAX_CLIP_SECONDS)
  return [start, end]
}

/** Whether a clip is long enough to export. */
export function longEnough([start, end]: ClipRange) {
  return end - start >= MIN_CLIP_SECONDS
}

/**
 * What tapping a line does to the selection:
 * - with nothing selected, it selects that line;
 * - on a selected line it unselects it, along with every line after it, so no gap is left;
 * - on a line outside, it stretches the selection to that line when the clip stays within the
 *   maximum length, and otherwise starts a new selection from that line alone.
 */
export function tapLine(
  lines: LyricLine[],
  selection: Selection | null,
  tapped: number,
  duration: number
): Selection | null {
  if (!selection) return { first: tapped, last: tapped }
  const { first, last } = selection

  if (tapped >= first && tapped <= last) {
    if (tapped === first) return null
    let before = tapped - 1
    while (before > first && !isSung(lines[before])) before -= 1
    return { first, last: before }
  }

  const from = Math.min(first, tapped)
  const to = Math.max(last, tapped)
  const [start, end] = rangeOf(lines, { first: from, last: to }, duration)
  const whole = Math.floor(duration)
  const fits = Math.min(whole, lineEnd(lines, to, duration)) - start <= MAX_CLIP_SECONDS
  return fits && end > start ? { first: from, last: to } : { first: tapped, last: tapped }
}
