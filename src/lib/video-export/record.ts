import { loudnessAt } from "@/lib/video-export/fade"
import { GRAPHICS_LOST } from "@/lib/video-export/guard"

import { t } from "@/lib/i18n"
const MIME_CANDIDATES = [
  // level 4.0: needed for 1080×1920
  'video/mp4;codecs="avc1.640028,mp4a.40.2"',
  'video/mp4;codecs="avc1.42E028,mp4a.40.2"',
  "video/mp4",
  'video/webm;codecs="vp9,opus"',
  "video/webm",
]

const FPS = 30

/** The best container this browser can record, MP4 first. Null when it cannot record at all. */
export function pickMimeType() {
  if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) return null
  return MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type)) ?? null
}

type RecordOptions = {
  canvas: HTMLCanvasElement
  /** Video bits per second. */
  bitrate: number
  context: AudioContext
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

/**
 * Records canvas + audio in real time. The audio comes from the decoded file and drives the
 * clock, so the lyrics in the video are sample-accurate. Nothing is played out loud.
 */
export function recordClip({ canvas, bitrate, context, buffer, start, end, fade, draw, onProgress, signal }: RecordOptions) {
  const mimeType = pickMimeType()
  if (!mimeType) return Promise.reject(new Error(t("This browser cannot record video")))

  return new Promise<Blob>((resolve, reject) => {
    const destination = context.createMediaStreamDestination()
    const source = context.createBufferSource()
    source.buffer = buffer
    const volume = context.createGain()
    source.connect(volume).connect(destination)

    draw(start)
    const stream = new MediaStream([
      ...canvas.captureStream(FPS).getVideoTracks(),
      ...destination.stream.getAudioTracks(),
    ])
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: bitrate,
      audioBitsPerSecond: 192_000,
    })
    const chunks: Blob[] = []
    let timer = 0
    let failure: Error | null = null

    const cleanup = () => {
      window.clearInterval(timer)
      signal.removeEventListener("abort", onAbort)
      canvas.removeEventListener("contextlost", onLost)
      document.removeEventListener("visibilitychange", onHidden)
      stream.getTracks().forEach((track) => track.stop())
      try {
        source.stop()
      } catch {
        // already stopped
      }
      source.disconnect()
      volume.disconnect()
    }
    const finish = (error: Error | null) => {
      failure = error
      if (recorder.state !== "inactive") recorder.stop()
    }
    const onAbort = () => finish(new DOMException(t("Export cancelled"), "AbortError"))
    const onLost = () => finish(new Error(t(GRAPHICS_LOST)))
    // a hidden tab stops painting, which would freeze the video part of the recording
    const onHidden = () => {
      if (document.hidden) finish(new Error(t("Export stopped: keep this tab open and visible")))
    }

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data)
    }
    recorder.onerror = () => finish(new Error(t("Recording failed")))
    recorder.onstop = () => {
      cleanup()
      if (failure) reject(failure)
      else resolve(new Blob(chunks, { type: mimeType.split(";")[0] }))
    }
    signal.addEventListener("abort", onAbort)
    canvas.addEventListener("contextlost", onLost)
    document.addEventListener("visibilitychange", onHidden)

    recorder.start(1000)
    const startedAt = context.currentTime
    source.start(startedAt, start, end - start)
    if (fade > 0) {
      const curve = Array.from({ length: 64 }, (_, step) => loudnessAt(end - fade + (fade * step) / 63, end, fade))
      volume.gain.setValueCurveAtTime(curve, startedAt + Math.max(0, end - fade - start), fade)
    }
    timer = window.setInterval(() => {
      const elapsed = context.currentTime - startedAt
      draw(Math.min(end, start + elapsed))
      onProgress(Math.min(1, elapsed / (end - start)))
      if (elapsed >= end - start) finish(null)
    }, 1000 / FPS)
  })
}
