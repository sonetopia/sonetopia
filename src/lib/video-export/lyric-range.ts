import type { LyricLine } from "@/lib/lyrics"

/** Where a lyric line ends: when the next one starts, or the end of the song. */
export function lineEnd(lines: LyricLine[], index: number, duration: number) {
  return Math.min(duration, Math.ceil(lines[index + 1]?.time ?? duration))
}

/**
 * The line a clip starting at `start` opens on. The slider works in whole seconds, so a line at
 * 108.6s starts a clip at 108: compare whole seconds, or that line could never be found again.
 * `picked` settles the tie when two lines share a second.
 */
export function lineAtStart(lines: LyricLine[], start: number, picked?: number) {
  if (picked !== undefined && lines[picked] && Math.floor(lines[picked].time) === start) return picked
  return lines.findLastIndex((line) => line.text.trim() !== "" && Math.floor(line.time) <= start)
}

/** The line a clip ending at `end` finishes on, or -1 when the end sits between lines. */
export function lineAtEnd(lines: LyricLine[], end: number, duration: number, picked?: number) {
  if (picked !== undefined && lines[picked] && lineEnd(lines, picked, duration) === end) return picked
  return lines.findLastIndex(
    (line, index) => line.text.trim() !== "" && Math.abs(lineEnd(lines, index, duration) - end) <= 1
  )
}
