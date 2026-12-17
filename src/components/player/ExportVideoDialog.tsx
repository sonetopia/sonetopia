import { useEffect, useRef, useState } from "react"
import { Download, LoaderCircle, Share2 } from "lucide-react"
import { getAudio, mediaUrl } from "@/api/audio"
import winningSonArt from "@/assets/winning-son.jpg"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { Slider } from "@/components/ui/slider"
import { useCoverUrl } from "@/lib/covers"
import { formatDuration, type Track } from "@/lib/library"
import { activeLineIndex, type LyricLine } from "@/lib/lyrics"
import {
  EXPORT_THEMES,
  FRAME_HEIGHT,
  FRAME_WIDTH,
  drawFrame,
  loadFrameFonts,
  type ExportThemeId,
  type FrameAssets,
} from "@/lib/video-export/frames"
import { MAX_CLIP_SECONDS, clampRange, type ClipRange } from "@/lib/video-export/range"
import { pickMimeType, recordClip } from "@/lib/video-export/record"

const DEFAULT_CLIP_SECONDS = 30

/** What was playing when the dialog opened; it stays put even if the queue moves on. */
export type ExportJob = {
  track: Track
  lines: LyricLine[]
  position: number
  duration: number
  theme: string
}

function loadImage(src: string | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null)
  return new Promise((resolve) => {
    const image = new Image()
    // a cross-origin image without CORS would taint the canvas and break recording
    if (!src.startsWith("blob:") && !src.startsWith("data:")) image.crossOrigin = "anonymous"
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })
}

/** Starts at the line being sung, so the clip does not open mid-sentence. */
function initialRange({ lines, position, duration }: ExportJob): ClipRange {
  const active = activeLineIndex(lines, position)
  const from = active >= 0 ? Math.floor(lines[active].time) : 0
  const start = Math.max(0, Math.min(from, duration - DEFAULT_CLIP_SECONDS))
  return [start, Math.min(duration, start + DEFAULT_CLIP_SECONDS)]
}

export function ExportVideoDialog({ job, onClose }: { job: ExportJob | null; onClose: () => void }) {
  return (
    <Dialog open={job !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Export video (experimental)</DialogTitle>
          <DialogDescription className="truncate">
            {job ? `${job.track.title} · up to ${MAX_CLIP_SECONDS} seconds` : null}
          </DialogDescription>
        </DialogHeader>
        {job ? <ExportBody job={job} /> : null}
      </DialogContent>
    </Dialog>
  )
}

type Status =
  | { kind: "idle" }
  | { kind: "preparing" }
  | { kind: "recording"; progress: number; realtime: boolean }
  | { kind: "done"; url: string; file: File }
  | { kind: "error"; message: string }

function ExportBody({ job }: { job: ExportJob }) {
  const { track, lines, duration } = job
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const audioRef = useRef<AudioBuffer | null>(null)
  const coverUrl = useCoverUrl(track)
  const [theme, setTheme] = useState<ExportThemeId>(job.theme === "vinyl" ? "vinyl" : "winning-son")
  const [range, setRange] = useState<ClipRange>(() => initialRange(job))
  const [previewAt, setPreviewAt] = useState(() => initialRange(job)[0])
  const [assets, setAssets] = useState<FrameAssets | null>(null)
  const [status, setStatus] = useState<Status>({ kind: "idle" })
  const supported = typeof VideoEncoder !== "undefined" || pickMimeType() !== null
  const busy = status.kind === "preparing" || status.kind === "recording"
  const [start, end] = range

  useEffect(() => {
    let stale = false
    void Promise.all([
      loadImage(winningSonArt),
      loadImage("/logo-orange-small.png"),
      loadImage(coverUrl),
      loadFrameFonts(),
    ]).then(([art, logo, cover]) => {
      if (!stale) setAssets({ art, logo, cover })
    })
    return () => {
      stale = true
    }
  }, [coverUrl])

  const frame = (time: number, canvas = canvasRef.current) => {
    const ctx = canvas?.getContext("2d")
    if (!ctx || !assets) return
    drawFrame(ctx, { theme, lines, time, title: track.title, artist: track.artist, assets })
  }

  useEffect(() => {
    // a moment into the line, so the preview shows it after its entrance
    if (status.kind === "idle" || status.kind === "error") frame(previewAt + 0.3)
  })

  useEffect(() => () => abortRef.current?.abort(), [])

  const doneUrl = status.kind === "done" ? status.url : null
  useEffect(() => {
    if (!doneUrl) return
    return () => URL.revokeObjectURL(doneUrl)
  }, [doneUrl])

  async function startExport() {
    const controller = new AbortController()
    abortRef.current = controller
    // created inside the click, or the browser keeps it suspended
    const context = new AudioContext()
    setStatus({ kind: "preparing" })
    try {
      await context.resume()
      if (!audioRef.current) {
        const fresh = await getAudio(track.id)
        const url = mediaUrl(fresh.signedUrl)
        if (!url) throw new Error("Could not resolve the audio URL")
        const response = await fetch(url, { signal: controller.signal })
        if (!response.ok) throw new Error("Could not download the audio")
        audioRef.current = await context.decodeAudioData(await response.arrayBuffer())
      }
      controller.signal.throwIfAborted()
      const canvas = canvasRef.current
      if (!canvas || !assets) throw new Error("The preview is not ready yet")

      const { canRender, renderClip } = await import("@/lib/video-export/render")
      const fast = await canRender(canvas.width, canvas.height, audioRef.current)
      controller.signal.throwIfAborted()

      let shown = -1
      const options = {
        canvas,
        buffer: audioRef.current,
        start,
        end,
        draw: frame,
        signal: controller.signal,
        onProgress: (ratio: number) => {
          const percent = Math.floor(ratio * 100)
          if (percent === shown) return
          shown = percent
          setStatus({ kind: "recording", progress: percent, realtime: !fast })
        },
      }
      // browsers without their own encoders record in real time instead
      let blob: Blob
      if (fast) {
        // Rendering into a canvas that is on screen is far slower, so use a detached one.
        const offscreen = document.createElement("canvas")
        offscreen.width = FRAME_WIDTH
        offscreen.height = FRAME_HEIGHT
        blob = await renderClip({
          ...options,
          canvas: offscreen,
          draw: (time) => frame(time, offscreen),
        })
      } else {
        blob = await recordClip({ ...options, context })
      }
      const extension = blob.type.includes("mp4") ? "mp4" : "webm"
      const name = `${track.title.replace(/[\\/:*?"<>|]+/g, "").trim() || "sonetopia"}.${extension}`
      const file = new File([blob], name, { type: blob.type })
      setStatus({ kind: "done", file, url: URL.createObjectURL(blob) })
    } catch (cause) {
      if (controller.signal.aborted) setStatus({ kind: "idle" })
      else {
        const message = cause instanceof Error ? cause.message : "Export failed"
        setStatus({ kind: "error", message })
      }
    } finally {
      void context.close()
    }
  }

  const canShare =
    status.kind === "done" && Boolean(navigator.canShare?.({ files: [status.file] }))

  return (
    <div className="flex flex-col gap-4">
      {status.kind === "done" ? (
        <video
          src={status.url}
          controls
          playsInline
          className="mx-auto aspect-9/16 h-[46svh] rounded-lg bg-black"
        />
      ) : null}
      <canvas
        ref={canvasRef}
        width={FRAME_WIDTH}
        height={FRAME_HEIGHT}
        aria-label="Video preview"
        className={status.kind === "done" ? "hidden" : "mx-auto aspect-9/16 h-[46svh] rounded-lg border"}
      />

      <SegmentedControl
        aria-label="Video theme"
        value={theme}
        onValueChange={(value) => {
          if (busy) return
          setTheme(value as ExportThemeId)
          setStatus({ kind: "idle" })
        }}
        options={EXPORT_THEMES.map((item) => ({ value: item.id, label: item.label }))}
      />

      <div className="space-y-2">
        <Slider
          aria-label="Clip range"
          min={0}
          max={Math.floor(duration)}
          step={1}
          value={range}
          disabled={busy}
          onValueChange={(value) => {
            const next = clampRange(value as ClipRange, range, Math.floor(duration))
            setPreviewAt(next[0] !== start ? next[0] : next[1] - 1)
            setRange(next)
            setStatus({ kind: "idle" })
          }}
        />
        <p className="flex justify-between text-xs tabular-nums text-muted-foreground">
          <span>{start > 0 ? formatDuration(start) : "0:00"}</span>
          <span>{Math.round(end - start)}s selected</span>
          <span>{formatDuration(end)}</span>
        </p>
      </div>

      {!supported ? (
        <p role="alert" className="text-sm text-muted-foreground">
          This browser cannot record video. Try a recent Chrome or Safari.
        </p>
      ) : status.kind === "error" ? (
        <p role="alert" className="text-sm text-destructive">
          {status.message}
        </p>
      ) : status.kind === "recording" ? (
        <p className="text-sm text-muted-foreground">
          {status.realtime
            ? `Recording ${status.progress}% — takes as long as the clip. Keep this tab open.`
            : `Creating video ${status.progress}%`}
        </p>
      ) : null}

      <DialogFooter>
        {busy ? (
          <Button variant="outline" onClick={() => abortRef.current?.abort()}>
            <LoaderCircle className="animate-spin" />
            Cancel
          </Button>
        ) : status.kind === "done" ? (
          <>
            {canShare ? (
              <Button
                variant="outline"
                onClick={() => void navigator.share({ files: [status.file] }).catch(() => {})}
              >
                <Share2 />
                Share
              </Button>
            ) : null}
            <Button render={<a href={status.url} download={status.file.name} />}>
              <Download />
              Download
            </Button>
          </>
        ) : (
          <Button disabled={!supported || !assets} onClick={() => void startExport()}>
            Create video
          </Button>
        )}
      </DialogFooter>
    </div>
  )
}
