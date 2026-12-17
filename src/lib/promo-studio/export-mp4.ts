import {
  PROMO_FONT,
  PROMO_FPS,
  PROMO_HEIGHT,
  PROMO_MONO,
  PROMO_WIDTH,
} from "@/lib/promo-studio/palette"

const VIDEO_BITRATE = 8_000_000

export async function loadPromoFonts() {
  if (typeof document === "undefined" || !("fonts" in document)) return
  await Promise.all(
    [
      `400 13px ${PROMO_FONT}`,
      `500 14px ${PROMO_FONT}`,
      `600 22px ${PROMO_FONT}`,
      `400 10px ${PROMO_MONO}`,
      `700 8px ${PROMO_MONO}`,
    ].map((spec) => document.fonts.load(spec).catch(() => []))
  )
}

export async function renderPromoMp4(options: {
  duration: number
  fps?: number
  draw: (ctx: CanvasRenderingContext2D, time: number) => void
  onProgress?: (ratio: number) => void
  signal?: AbortSignal
}): Promise<{ blob: Blob; extension: "mp4" | "webm" }> {
  const fps = options.fps ?? PROMO_FPS
  await loadPromoFonts()

  const canvas = document.createElement("canvas")
  canvas.width = PROMO_WIDTH
  canvas.height = PROMO_HEIGHT
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("Could not initialize 2D canvas context")

  const {
    BufferTarget,
    CanvasSource,
    Mp4OutputFormat,
    Output,
    canEncodeVideo,
  } = await import("mediabunny")

  const canAvc =
    typeof VideoEncoder !== "undefined" &&
    (await canEncodeVideo("avc", {
      width: PROMO_WIDTH,
      height: PROMO_HEIGHT,
      bitrate: VIDEO_BITRATE,
    }).catch(() => false))

  if (canAvc) {
    const target = new BufferTarget()
    const output = new Output({
      format: new Mp4OutputFormat({ fastStart: "in-memory" }),
      target,
    })
    const video = new CanvasSource(canvas, { codec: "avc", bitrate: VIDEO_BITRATE })
    output.addVideoTrack(video, { frameRate: fps })

    try {
      await output.start()
      const totalFrames = Math.max(1, Math.round(options.duration * fps))
      for (let frame = 0; frame < totalFrames; frame++) {
        options.signal?.throwIfAborted()
        options.draw(ctx, frame / fps)
        await video.add(frame / fps, 1 / fps)
        if (frame % 12 === 0) {
          options.onProgress?.(frame / totalFrames)
          await new Promise((resolve) => setTimeout(resolve, 0))
        }
      }
      await output.finalize()
    } catch (cause) {
      await output.cancel().catch(() => {})
      throw cause
    }

    if (!target.buffer) throw new Error("MP4 encoder produced an empty buffer")
    options.onProgress?.(1)
    return {
      blob: new Blob([target.buffer], { type: "video/mp4" }),
      extension: "mp4",
    }
  }

  // Fallback for browsers without WebCodecs H.264 encoding: real-time MediaRecorder
  const mime =
    ["video/mp4;codecs=avc1", "video/webm;codecs=vp9", "video/webm"].find((m) =>
      typeof MediaRecorder !== "undefined" ? MediaRecorder.isTypeSupported(m) : false
    ) ?? ""
  if (!mime) throw new Error("This browser supports neither WebCodecs H.264 nor MediaRecorder")

  const stream = canvas.captureStream(fps)
  const recorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: VIDEO_BITRATE,
  })
  const chunks: BlobPart[] = []
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data)
  }

  return await new Promise((resolve, reject) => {
    recorder.onerror = () => reject(new Error("MediaRecorder failed"))
    recorder.onstop = () => {
      options.onProgress?.(1)
      const isMp4 = mime.startsWith("video/mp4")
      resolve({
        blob: new Blob(chunks, { type: isMp4 ? "video/mp4" : "video/webm" }),
        extension: isMp4 ? "mp4" : "webm",
      })
    }
    recorder.start()
    const started = performance.now()
    const tick = () => {
      if (options.signal?.aborted) {
        recorder.stop()
        reject(new DOMException("Aborted", "AbortError"))
        return
      }
      const elapsed = (performance.now() - started) / 1000
      options.draw(ctx, Math.min(options.duration, elapsed))
      options.onProgress?.(Math.min(1, elapsed / options.duration))
      if (elapsed >= options.duration) {
        recorder.stop()
      } else {
        requestAnimationFrame(tick)
      }
    }
    tick()
  })
}
