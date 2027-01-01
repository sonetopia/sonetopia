/**
 * Faster-than-real-time export: every frame is drawn and encoded as quickly as the device can,
 * with WebCodecs. Loaded on demand, together with the MP4 muxer, when an export starts.
 */
import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  canEncodeAudio,
  canEncodeVideo,
} from "mediabunny"
import { loudnessAt } from "@/lib/video-export/fade"
import { guardExport } from "@/lib/video-export/guard"
import { t } from "@/lib/i18n"

const FPS = 30
const AUDIO_BITRATE = 192_000

type RenderOptions = {
  canvas: HTMLCanvasElement
  /** Video bits per second. */
  bitrate: number
  buffer: AudioBuffer
  start: number
  /** May be later than the end of the song: the rest is silent. */
  end: number
  /** Seconds before `end` over which the music fades out. */
  fade: number
  /** Draws the frame for `time` seconds into the song. */
  draw: (time: number) => void
  onProgress: (ratio: number) => void
  signal: AbortSignal
}

/** Copies `[from, to)` seconds out of a decoded song, with silence after its end. */
function slice(buffer: AudioBuffer, from: number, to: number, loudness: (time: number) => number) {
  const first = Math.floor(from * buffer.sampleRate)
  const last = Math.floor(to * buffer.sampleRate)
  const fades = loudness(to) < 1
  const part = new AudioBuffer({
    length: Math.max(1, last - first),
    numberOfChannels: buffer.numberOfChannels,
    sampleRate: buffer.sampleRate,
  })
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = part.getChannelData(channel)
    samples.set(buffer.getChannelData(channel).subarray(first, last))
    if (!fades) continue
    for (let index = 0; index < samples.length; index++) {
      samples[index] *= loudness((first + index) / buffer.sampleRate)
    }
  }
  return part
}

/** Whether this browser can encode H.264 and AAC itself. */
export async function canRender(width: number, height: number, bitrate: number, buffer: AudioBuffer) {
  if (typeof VideoEncoder === "undefined" || typeof AudioEncoder === "undefined") return false
  const [video, audio] = await Promise.all([
    canEncodeVideo("avc", { width, height, bitrate }),
    canEncodeAudio("aac", {
      numberOfChannels: buffer.numberOfChannels,
      sampleRate: buffer.sampleRate,
      bitrate: AUDIO_BITRATE,
    }),
  ])
  return video && audio
}

export async function renderClip({ canvas, bitrate, buffer, start, end, fade, draw, onProgress, signal }: RenderOptions) {
  const target = new BufferTarget()
  // the index goes at the front, so players and social apps know the size straight away
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target })
  const video = new CanvasSource(canvas, { codec: "avc", bitrate })
  const audio = new AudioBufferSource({ codec: "aac", bitrate: AUDIO_BITRATE })
  output.addVideoTrack(video, { frameRate: FPS })
  output.addAudioTrack(audio)
  const guard = guardExport(canvas, signal)

  try {
    await guard.step(output.start())
    const length = end - start
    const loudness = (time: number) => loudnessAt(time, end, fade)
    const frames = Math.max(1, Math.round(length * FPS))
    for (let frame = 0; frame < frames; frame++) {
      signal.throwIfAborted()
      // one second of sound ahead of each second of picture keeps the two interleaved
      if (frame % FPS === 0) {
        const from = start + frame / FPS
        await guard.step(audio.add(slice(buffer, from, Math.min(end, from + 1), loudness)))
      }
      draw(start + frame / FPS)
      await guard.step(video.add(frame / FPS, 1 / FPS))
      if (frame % 10 === 0) {
        onProgress(frame / frames)
        // let the page repaint the progress and react to Cancel
        await new Promise((resolve) => setTimeout(resolve, 0))
      }
    }
    await guard.step(output.finalize())
  } catch (cause) {
    // not waited for: an encoder that is gone never answers this either
    void output.cancel().catch(() => {})
    throw cause
  } finally {
    guard.stop()
  }
  if (!target.buffer) throw new Error(t("Export produced no file"))
  onProgress(1)
  return new Blob([target.buffer], { type: "video/mp4" })
}
