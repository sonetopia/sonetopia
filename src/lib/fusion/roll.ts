import { newSeed } from "@/lib/fusion/random"

/**
 * Which film a song is shown as. Every time a song starts it is a new one, but until then it stays
 * the same: seeking, turning the phone or opening the export dialog does not shuffle the scenes.
 */
type Roll = { track: string; seed: number; position: number }

/** A song at most this many seconds in has only just started. */
const START_SECONDS = 1.5
/** Going back over less than this is not starting again. */
const REWOUND_SECONDS = 5

let roll: Roll | null = null
const listeners = new Set<() => void>()

/** The film the song is shown as now. */
export function seedOf(track: string) {
  if (roll?.track !== track) roll = { track, seed: newSeed(), position: 0 }
  return roll.seed
}

/** Keeps track of where the song is, to notice that it starts again. */
export function followPlayback(track: string, position: number) {
  seedOf(track)
  if (!roll) return
  const isRestart = position < START_SECONDS && roll.position - position > REWOUND_SECONDS
  roll = { track, seed: isRestart ? newSeed() : roll.seed, position }
  if (isRestart) listeners.forEach((notify) => notify())
}

export function subscribeToRoll(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
