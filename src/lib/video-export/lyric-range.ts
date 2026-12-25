import type { LyricLine } from "@/lib/lyrics"
import { MIN_CLIP_SECONDS, type ClipRange } from "@/lib/video-export/range"

const isSung = (line: LyricLine | undefined) => Boolean(line && line.text.trim() !== "")

/** Music before the first or after the last words that is too short to be worth picking, in seconds. */
const TOO_SHORT = 1

/** The index that stands for the music before the first words, as if it were a line above the others. */
export const OPENING = -1

/** Where a lyric line ends: when the next one starts, or the end of the song. */
export function lineEnd(lines: LyricLine[], index: number, duration: number) {
  // synced lyrics can open with an empty line at 0:00, which does not end the opening
  const next = index === OPENING ? lines.find(isSung) : lines[index + 1]
  return Math.min(duration, Math.ceil(next?.time ?? duration))
}

/** Whether there is music before the first words. */
export function hasOpening(lines: LyricLine[]) {
  return (lines.find(isSung)?.time ?? 0) >= TOO_SHORT
}

/**
 * The line that stands for the music after the last words, by index. Synced lyrics usually close
 * with an empty line; when they do not, the last words already run to the end of the song.
 */
export function endingIndex(lines: LyricLine[], duration: number): number | null {
  const last = lines.length - 1
  if (last < 0 || isSung(lines[last])) return null
  return duration - lines[last].time >= TOO_SHORT ? last : null
}

/** The lines of a clip, by index: all of them from `first` to `last`, with no gap. */
export type Selection = { first: number; last: number }

/** Everything, from the first second to the last. */
export function wholeSong(lines: LyricLine[]): Selection {
  return { first: hasOpening(lines) ? OPENING : 0, last: lines.length - 1 }
}

/** The clip a selection makes: from where its first line starts to where its last line ends. */
export function rangeOf(lines: LyricLine[], { first, last }: Selection, duration: number): ClipRange {
  const whole = Math.floor(duration)
  const start = first === OPENING ? 0 : Math.min(whole, Math.max(0, Math.floor(lines[first].time)))
  // whole seconds, except that the end of the song is not cut short
  const end = last === lines.length - 1 ? duration : Math.min(whole, lineEnd(lines, last, duration))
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
 * - on the selected opening it unselects only that, and the clip starts at the first words again;
 * - on a line outside, it stretches the selection to that line, filling the lines between. A clip
 *   has no maximum length.
 */
export function tapLine(
  lines: LyricLine[],
  selection: Selection | null,
  tapped: number,
  duration: number
): Selection | null {
  if (!selection) return { first: tapped, last: tapped }
  const { first, last } = selection

  if (tapped === OPENING && first === OPENING) {
    const words = lines.findIndex(isSung)
    return words <= last ? { first: words, last } : null
  }

  if (tapped >= first && tapped <= last) {
    if (tapped === first) return null
    let before = tapped - 1
    while (before > first && !isSung(lines[before])) before -= 1
    return { first, last: before }
  }

  const from = Math.min(first, tapped)
  const to = Math.max(last, tapped)
  const [start, end] = rangeOf(lines, { first: from, last: to }, duration)
  return end > start ? { first: from, last: to } : { first: tapped, last: tapped }
}
