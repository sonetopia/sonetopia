export const MAX_CLIP_SECONDS = 59
export const MIN_CLIP_SECONDS = 5

export type ClipRange = [start: number, end: number]

/**
 * Keeps a two-thumb selection inside the track and between the minimum and maximum length.
 * The thumb being dragged wins: the other one is pulled along behind it.
 */
export function clampRange(next: ClipRange, previous: ClipRange, duration: number): ClipRange {
  const total = Math.max(duration, MIN_CLIP_SECONDS)
  const min = Math.min(MIN_CLIP_SECONDS, total)
  let [start, end] = next
  const movedStart = start !== previous[0]

  if (movedStart) {
    start = Math.min(Math.max(0, start), total - min)
    end = Math.min(total, Math.max(start + min, Math.min(end, start + MAX_CLIP_SECONDS)))
  } else {
    end = Math.min(Math.max(min, end), total)
    start = Math.max(0, Math.min(end - min, Math.max(start, end - MAX_CLIP_SECONDS)))
  }
  return [start, end]
}

/** Breaks `text` into at most `maxLines` lines no wider than `maxWidth`. */
export function wrapText(
  measure: (text: string) => number,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const lines: string[] = []
  let line = ""
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word
    if (!line || measure(candidate) <= maxWidth) {
      line = candidate
      continue
    }
    lines.push(line)
    line = word
  }
  if (line) lines.push(line)
  if (lines.length <= maxLines) return lines
  const kept = lines.slice(0, maxLines)
  kept[maxLines - 1] = `${kept[maxLines - 1]}…`
  return kept
}
