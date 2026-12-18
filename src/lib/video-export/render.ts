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

const FPS = 30
const AUDIO_BITRATE = 192_000

type RenderOptions = {
  canvas: HTMLCanvasElement
  /** Video bits per second. */
  bitrate: number
  buffer: AudioBuffer
  start: number
  end: number
  /** Draws the frame for `time` seconds into the song. */
  draw: (time: number) => void
  onProgress: (ratio: number) => void
  signal: AbortSignal
}

/** Copies `[from, to)` seconds out of a decoded song. */
function slice(buffer: AudioBuffer, from: number, to: number) {
  const first = Math.floor(from * buffer.sampleRate)
  const last = Math.min(buffer.length, Math.floor(to * buffer.sampleRate))
  const part = new AudioBuffer({
    length: Math.max(1, last - first),
    numberOfChannels: buffer.numberOfChannels,
    sampleRate: buffer.sampleRate,
  })
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    part.copyToChannel(buffer.getChannelData(channel).subarray(first, last), channel)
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

export async function renderClip({ canvas, bitrate, buffer, start, end, draw, onProgress, signal }: RenderOptions) {
  const target = new BufferTarget()
  // the index goes at the front, so players and social apps know the size straight away
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target })
  const video = new CanvasSource(canvas, { codec: "avc", bitrate })
  const audio = new AudioBufferSource({ codec: "aac", bitrate: AUDIO_BITRATE })
  output.addVideoTrack(video, { frameRate: FPS })
  output.addAudioTrack(audio)

  try {
    await output.start()
    const length = Math.min(end, buffer.duration) - start
    const frames = Math.max(1, Math.round(length * FPS))
    for (let frame = 0; frame < frames; frame++) {
      signal.throwIfAborted()
      // one second of sound ahead of each second of picture keeps the two interleaved
      if (frame % FPS === 0) {
        const from = start + frame / FPS
        await audio.add(slice(buffer, from, Math.min(start + length, from + 1)))
      }
      draw(start + frame / FPS)
      await video.add(frame / FPS, 1 / FPS)
      if (frame % 10 === 0) {
        onProgress(frame / frames)
        // let the page repaint the progress and react to Cancel
        await new Promise((resolve) => setTimeout(resolve, 0))
      }
    }
    await output.finalize()
  } catch (cause) {
    await output.cancel().catch(() => {})
    throw cause
  }
  if (!target.buffer) throw new Error("Export produced no file")
  onProgress(1)
  return new Blob([target.buffer], { type: "video/mp4" })
}
