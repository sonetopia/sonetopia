/**
 * How loud the music is at `time`, from 0 to 1, when it fades out over the last `fade` seconds
 * before `end`. It drops quickly at first, so that a line that is not part of the clip is hardly
 * heard. A `fade` of 0 leaves the music as it is.
 */
export function loudnessAt(time: number, end: number, fade: number) {
  if (fade <= 0) return 1
  const left = Math.min(1, Math.max(0, (end - time) / fade))
  return left * left
}
