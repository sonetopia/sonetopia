import type { Message } from "@/lib/i18n"
import { loadJSON, saveJSON } from "@/lib/persist"

/** Centre of each band in Hz: bass, low mids, mids, high mids, treble. */
export const EQ_BANDS = [60, 230, 910, 3600, 14000] as const
export const EQ_LIMIT_DB = 12

export type EqualizerSettings = {
  enabled: boolean
  /** Boost or cut per band in dB, in the order of `EQ_BANDS`. */
  gains: number[]
}

export const EQ_PRESETS: { id: string; label: Message; gains: number[] }[] = [
  { id: "flat", label: "Flat", gains: [0, 0, 0, 0, 0] },
  { id: "bass", label: "Bass boost", gains: [6, 3, 0, 0, 0] },
  { id: "vocal", label: "Vocal", gains: [-3, 0, 4, 3, 0] },
  { id: "treble", label: "Treble boost", gains: [0, 0, 0, 3, 6] },
  { id: "loudness", label: "Loudness", gains: [5, 1, -1, 2, 5] },
  { id: "night", label: "Night", gains: [-6, -2, 2, 1, -3] },
]

const EQ_KEY = "sonetopia:equalizer"

export const equalizerSupported = () => typeof AudioContext !== "undefined"

/** Always one number per band, within the limit, whatever was stored. */
export function normalizeGains(gains: unknown): number[] {
  return EQ_BANDS.map((_, index) => {
    const value = Array.isArray(gains) ? Number(gains[index]) : 0
    return Number.isFinite(value) ? Math.min(EQ_LIMIT_DB, Math.max(-EQ_LIMIT_DB, value)) : 0
  })
}

export function loadEqualizer(): EqualizerSettings {
  const stored = loadJSON<Partial<EqualizerSettings> | null>(EQ_KEY, null)
  return {
    enabled: stored?.enabled === true && equalizerSupported(),
    gains: normalizeGains(stored?.gains),
  }
}

export const saveEqualizer = (settings: EqualizerSettings) => saveJSON(EQ_KEY, settings)

/** The preset these gains belong to, or "custom". */
export function presetOf(gains: number[]) {
  return (
    EQ_PRESETS.find((preset) => preset.gains.every((gain, index) => gain === gains[index]))?.id ??
    "custom"
  )
}

/** "60 Hz", "3.6 kHz" */
export const bandLabel = (hz: number) => (hz < 1000 ? `${hz} Hz` : `${hz / 1000} kHz`)

/** Volume factor that keeps the loudest boosted frequency at its original level, so nothing clips. */
export function preampFor(peak: number) {
  return peak > 1 ? 1 / peak : 1
}

const PROBE_COUNT = 96
/** Frequencies from 20 Hz to 20 kHz at which the combined response is measured. */
const PROBES = Float32Array.from(
  { length: PROBE_COUNT },
  (_, index) => 20 * 1000 ** (index / (PROBE_COUNT - 1))
)
/** Slow enough not to click, fast enough to follow a slider. */
const RAMP_S = 0.03

export type EqualizerGraph = {
  setGains: (gains: number[]) => void
  resume: () => void
  close: () => void
}

/**
 * Routes the element through one filter per band. This cannot be undone for that element: to get
 * plain playback back it has to be replaced. Call it from a user action, or the browser keeps the
 * context suspended and the element silent.
 */
export function createEqualizerGraph(audio: HTMLAudioElement, gains: number[]): EqualizerGraph {
  const context = new AudioContext({ latencyHint: "playback" })
  const source = context.createMediaElementSource(audio)
  const preamp = context.createGain()
  const filters = EQ_BANDS.map((frequency) => {
    const filter = context.createBiquadFilter()
    // not shelves for the outer bands: those reach only half their gain at the labelled frequency
    filter.type = "peaking"
    filter.frequency.value = frequency
    filter.Q.value = 0.8
    return filter
  })
  let last: AudioNode = source
  for (const node of [preamp, ...filters, context.destination]) last = last.connect(node)

  // `getFrequencyResponse` reads the current gain, which is still ramping on the audible filters,
  // so the peak is measured on a silent copy.
  const probe = context.createBiquadFilter()
  const magnitude = new Float32Array(PROBE_COUNT)
  const phase = new Float32Array(PROBE_COUNT)

  const peakOf = (values: number[]) => {
    const total = new Float32Array(PROBE_COUNT).fill(1)
    filters.forEach((filter, index) => {
      probe.type = filter.type
      probe.frequency.value = filter.frequency.value
      probe.Q.value = filter.Q.value
      probe.gain.value = values[index]
      probe.getFrequencyResponse(PROBES, magnitude, phase)
      for (let i = 0; i < PROBE_COUNT; i++) total[i] *= magnitude[i]
    })
    return Math.max(...total)
  }

  const setGains = (values: number[]) => {
    const now = context.currentTime
    filters.forEach((filter, index) => filter.gain.setTargetAtTime(values[index], now, RAMP_S))
    preamp.gain.setTargetAtTime(preampFor(peakOf(values)), now, RAMP_S)
  }
  const resume = () => {
    if (context.state !== "running" && context.state !== "closed") void context.resume().catch(() => {})
  }

  // start at the right levels instead of ramping up from flat
  filters.forEach((filter, index) => {
    filter.gain.value = gains[index]
  })
  preamp.gain.value = preampFor(peakOf(gains))
  // a phone call or another app can suspend the context while the element still counts as playing
  context.onstatechange = () => {
    if (!audio.paused) resume()
  }
  resume()

  return {
    setGains,
    resume,
    close: () => {
      context.onstatechange = null
      void context.close().catch(() => {})
    },
  }
}
