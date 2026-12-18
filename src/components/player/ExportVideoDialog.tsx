import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { Download, LoaderCircle, Pause, Play, Share2 } from "lucide-react"
import { getAudio, mediaUrl } from "@/api/audio"
import winningSonArt from "@/assets/winning-son.jpg"
import { Button } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox"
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
import { ANIMATED_THEMES } from "@/lib/animated-lyrics"
import { useCoverUrl } from "@/lib/covers"
import { formatDuration, type Track } from "@/lib/library"
import { activeLineIndex, type LyricLine } from "@/lib/lyrics"
import { clock } from "@/lib/video-export/frame-kit"
import {
  FRAME_HEIGHT,
  FRAME_WIDTH,
  RESOLUTIONS,
  drawFrame,
  loadFrameFonts,
  type ExportThemeId,
  type FrameAssets,
  type ResolutionId,
} from "@/lib/video-export/frames"
import { lineAtEnd, lineAtStart, lineEnd } from "@/lib/video-export/lyric-range"
import {
  MAX_CLIP_SECONDS,
  MIN_CLIP_SECONDS,
  clampRange,
  type ClipRange,
} from "@/lib/video-export/range"
import { pickMimeType, recordClip } from "@/lib/video-export/record"
import { saveExport } from "@/lib/video-export/store"

const DEFAULT_CLIP_SECONDS = 30
/** The preview is as tall as the controls beside it, so a desktop screen never needs to scroll. */
const PREVIEW_SIZE = "h-[34svh] md:h-[min(66svh,640px)]"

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

type Saved = { trackId: string; range: ClipRange }

/** The clip range outlives the dialog, so closing it by accident costs nothing. */
let saved: Saved | null = null

function restore(job: ExportJob): Saved {
  if (saved?.trackId === job.track.id) return saved
  saved = { trackId: job.track.id, range: initialRange(job) }
  return saved
}

function remember(patch: Partial<Omit<Saved, "trackId">>) {
  if (saved) saved = { ...saved, ...patch }
}

/** The size picked last time, so it does not have to be chosen again for every video. */
let savedResolution: ResolutionId = "1080p"

const RESOLUTION_OPTIONS = RESOLUTIONS.map(({ id, label }) => ({ value: id, label }))

type LyricOption = { value: string; label: string; index: number }

export function ExportVideoDialog({
  job,
  onClose,
}: {
  job: ExportJob | null
  onClose: () => void
}) {
  return (
    <Dialog open={job !== null} onOpenChange={(open) => !open && onClose()} disablePointerDismissal>
      <DialogContent className="flex max-h-[92svh] flex-col overflow-hidden md:max-w-4xl">
        <DialogHeader className="shrink-0">
          <DialogTitle>Export video (experimental)</DialogTitle>
          <DialogDescription className="truncate">
            {job
              ? `${job.track.title} · ${ANIMATED_THEMES.find((item) => item.id === job.theme)?.label ?? ""} · up to ${MAX_CLIP_SECONDS} seconds`
              : null}
          </DialogDescription>
        </DialogHeader>
        {job ? <ExportBody key={job.track.id} job={job} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  )
}

type Status =
  | { kind: "idle" }
  | { kind: "preparing" }
  | { kind: "recording"; progress: number; realtime: boolean }
  | { kind: "done"; url: string; file: File; stored: boolean | null }
  | { kind: "error"; message: string }

function ExportBody({ job, onClose }: { job: ExportJob; onClose: () => void }) {
  const { track, lines, duration } = job
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const audioRef = useRef<AudioBuffer | null>(null)
  const coverUrl = useCoverUrl(track)
  const [initial] = useState(() => restore(job))
  // Fixed when the dialog opens, so one video never flips colours halfway through.
  const [dark] = useState(() => document.documentElement.classList.contains("dark"))
  // the video uses whichever theme is playing; change it in the player to export another
  const theme: ExportThemeId = ANIMATED_THEMES.find((item) => item.id === job.theme)?.id ?? "winning-son"
  const [range, setRange] = useState<ClipRange>(initial.range)
  const [previewAt, setPreviewAt] = useState(initial.range[0])
  const [assets, setAssets] = useState<FrameAssets | null>(null)
  const [status, setStatus] = useState<Status>({ kind: "idle" })
  // which line a thumb was set to, for when two lines fall in the same second
  const [picked, setPicked] = useState<{ from?: number; to?: number }>({})
  const [resolution, setResolution] = useState<ResolutionId>(savedResolution)
  const size = RESOLUTIONS.find((item) => item.id === resolution) ?? RESOLUTIONS[0]
  const [previewing, setPreviewing] = useState(false)
  const previewRef = useRef<HTMLAudioElement | null>(null)
  const frameRef = useRef<(time: number) => void>(() => {})
  const rafRef = useRef(0)
  const supported = typeof VideoEncoder !== "undefined" || pickMimeType() !== null
  const busy = status.kind === "preparing" || status.kind === "recording"
  const [start, end] = range

  useEffect(() => {
    let stale = false
    void Promise.all([
      loadImage(winningSonArt),
      loadImage("/favicon.svg"),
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
    drawFrame(ctx, {
      theme,
      lines,
      time,
      duration,
      title: track.title,
      artist: track.artist,
      dark,
      assets,
    })
  }

  useEffect(() => {
    frameRef.current = (time) => frame(time)
  })

  const doneUrl = status.kind === "done" ? status.url : null
  useEffect(() => {
    if (!doneUrl) return
    return () => URL.revokeObjectURL(doneUrl)
  }, [doneUrl])

  useEffect(() => {
    // a moment into the line, so the preview shows it after its entrance
    if (!previewing && (status.kind === "idle" || status.kind === "error")) frame(previewAt + 0.3)
  })

  useEffect(
    () => () => {
      abortRef.current?.abort()
      cancelAnimationFrame(rafRef.current)
      previewRef.current?.pause()
    },
    []
  )

  function stopPreview() {
    cancelAnimationFrame(rafRef.current)
    previewRef.current?.pause()
    setPreviewing(false)
  }

  /** Plays the selected part with sound while the canvas follows it. */
  async function startPreview() {
    try {
      if (!previewRef.current) {
        const fresh = await getAudio(track.id)
        const url = mediaUrl(fresh.signedUrl)
        if (!url) throw new Error("Could not resolve the audio URL")
        previewRef.current = new Audio(url)
      }
      const audio = previewRef.current
      audio.currentTime = start
      await audio.play()
      setPreviewing(true)
      const tick = () => {
        if (audio.currentTime >= end || audio.ended) {
          stopPreview()
          return
        }
        frameRef.current(audio.currentTime)
        rafRef.current = requestAnimationFrame(tick)
      }
      rafRef.current = requestAnimationFrame(tick)
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not play the preview"
      setStatus({ kind: "error", message })
    }
  }

  function changeRange(next: ClipRange, at: number, choice: { from?: number; to?: number } = {}) {
    stopPreview()
    setPreviewAt(at)
    setRange(next)
    setPicked(choice)
    setStatus({ kind: "idle" })
    remember({ range: next })
  }

  const options: LyricOption[] = lines
    .flatMap((line, index) => (line.text.trim() ? [{ line, index }] : []))
    .map(({ line, index }) => ({
      value: String(index),
      label: `${clock(line.time)} · ${line.text.trim()}`,
      index,
    }))
  const fromLine = lineAtStart(lines, start, picked.from)
  const toLine = lineAtEnd(lines, end, duration, picked.to)
  const fromOption = options.find((option) => option.index === fromLine) ?? null
  // a clip cannot end before the line it starts on, so those lines are not offered
  const toOptions = options.filter((option) => option.index >= fromLine)
  const toOption = toOptions.find((option) => option.index === toLine) ?? null

  function pickResolution(next: ResolutionId) {
    savedResolution = next
    setResolution(next)
    setStatus({ kind: "idle" })
  }

  function pickFrom({ index }: LyricOption) {
    const whole = Math.floor(duration)
    const from = Math.floor(lines[index].time)
    const keep = end - from >= MIN_CLIP_SECONDS ? end : lineEnd(lines, index, duration)
    changeRange(clampRange([from, keep], range, whole), from, { from: index })
  }

  function pickTo({ index }: LyricOption) {
    const next = clampRange([start, lineEnd(lines, index, duration)], range, Math.floor(duration))
    changeRange(next, next[1] - 1, { to: index })
  }

  async function startExport() {
    stopPreview()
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
      const fast = await canRender(size.width, size.height, size.bitrate, audioRef.current)
      controller.signal.throwIfAborted()

      let shown = -1
      const options = {
        canvas,
        bitrate: size.bitrate,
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
        offscreen.width = size.width
        offscreen.height = size.height
        blob = await renderClip({
          ...options,
          canvas: offscreen,
          draw: (time) => frame(time, offscreen),
        })
      } else {
        // no detached canvas here: the recorder follows the one on screen, so it takes the size
        canvas.width = size.width
        canvas.height = size.height
        try {
          blob = await recordClip({ ...options, context })
        } finally {
          canvas.width = FRAME_WIDTH
          canvas.height = FRAME_HEIGHT
        }
      }
      const extension = blob.type.includes("mp4") ? "mp4" : "webm"
      const base = track.title.replace(/[\\/:*?"<>|]+/g, "").trim() || "sonetopia"
      const name = `${base} (${theme}, ${size.id}).${extension}`
      const file = new File([blob], name, { type: blob.type })
      setStatus({ kind: "done", file, url: URL.createObjectURL(blob), stored: null })
      const stored = await saveExport({
        trackId: track.id,
        title: track.title,
        artist: track.artist,
        theme,
        seconds: end - start,
        name,
        blob,
        createdAt: Date.now(),
      })
      setStatus((current) => (current.kind === "done" ? { ...current, stored } : current))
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

  const canShare = status.kind === "done" && Boolean(navigator.canShare?.({ files: [status.file] }))

  return (
    <>
      <div className="scrollbar-none -mx-4 min-h-0 flex-1 overflow-y-auto px-4">
        <div className="flex flex-col gap-4 md:flex-row md:gap-6">
          {/* On a phone the preview stays pinned while the controls scroll underneath it. */}
          <div className="sticky top-0 z-10 -mx-4 shrink-0 bg-popover px-4 pb-2 md:static md:mx-0 md:p-0">
            {status.kind === "done" ? (
              <video
                src={status.url}
                controls
                playsInline
                className={`mx-auto aspect-9/16 rounded-lg bg-black ${PREVIEW_SIZE}`}
              />
            ) : null}
            <canvas
              ref={canvasRef}
              width={FRAME_WIDTH}
              height={FRAME_HEIGHT}
              aria-label="Video preview"
              className={
                status.kind === "done"
                  ? "hidden"
                  : `mx-auto aspect-9/16 rounded-lg border ${PREVIEW_SIZE}`
              }
            />
          </div>

          <div className="scrollbar-none flex min-w-0 flex-1 flex-col gap-4 md:-mx-2 md:max-h-[min(66svh,640px)] md:overflow-y-auto md:px-2 md:py-1">
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
                <span>Clip</span>
                <span className="truncate">
                  Theme: {ANIMATED_THEMES.find((item) => item.id === theme)?.label}
                </span>
              </div>
              <Slider
                aria-label="Clip range"
                min={0}
                max={Math.floor(duration)}
                step={1}
                value={range}
                disabled={busy}
                onValueChange={(value) => {
                  const next = clampRange(value as ClipRange, range, Math.floor(duration))
                  changeRange(next, next[0] !== start ? next[0] : next[1] - 1)
                }}
              />
              <p className="flex justify-between text-xs text-muted-foreground tabular-nums">
                <span>{start > 0 ? formatDuration(start) : "0:00"}</span>
                <span>{Math.round(end - start)}s selected</span>
                <span>{formatDuration(end)}</span>
              </p>
            </div>

            {options.length > 0 ? (
              <div className="grid gap-2 sm:grid-cols-2">
                <LyricPicker
                  label="From lyric"
                  options={options}
                  selected={fromOption}
                  disabled={busy}
                  onPick={pickFrom}
                />
                <LyricPicker
                  label="To lyric"
                  options={toOptions}
                  selected={toOption}
                  disabled={busy}
                  onPick={pickTo}
                />
              </div>
            ) : null}

            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
                <span>Resolution</span>
                <span className="tabular-nums">
                  {size.width}×{size.height}
                </span>
              </div>
              <SegmentedControl
                aria-label="Resolution"
                value={resolution}
                onValueChange={pickResolution}
                options={RESOLUTION_OPTIONS}
                disabled={busy}
                className="flex w-full"
              />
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
            ) : status.kind === "done" ? (
              <p className="text-sm text-muted-foreground">
                {status.stored === false ? (
                  "This browser would not keep a copy, so download it now."
                ) : status.stored ? (
                  <>
                    Saved on this device.{" "}
                    <Link
                      to="/exports"
                      onClick={onClose}
                      className="font-medium text-primary underline-offset-4 hover:underline"
                    >
                      See all exports
                    </Link>
                  </>
                ) : (
                  "Saving a copy…"
                )}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <DialogFooter className="shrink-0">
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
          <>
            <Button
              variant="outline"
              disabled={!assets}
              onClick={() => (previewing ? stopPreview() : void startPreview())}
            >
              {previewing ? <Pause /> : <Play />}
              {previewing ? "Stop" : "Preview"}
            </Button>
            <Button disabled={!supported || !assets} onClick={() => void startExport()}>
              Create video
            </Button>
          </>
        )}
      </DialogFooter>
    </>
  )
}

function LyricPicker({
  label,
  options,
  selected,
  disabled,
  onPick,
}: {
  label: string
  options: LyricOption[]
  selected: LyricOption | null
  disabled: boolean
  onPick: (option: LyricOption) => void
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <Combobox
        items={options}
        value={selected}
        disabled={disabled}
        isItemEqualToValue={(a, b) => a.value === b.value}
        onValueChange={(option) => option && onPick(option)}
      >
        <ComboboxTrigger aria-label={label}>{selected?.label ?? "Custom"}</ComboboxTrigger>
        <ComboboxContent placeholder="Search lyrics…">
          <ComboboxEmpty>No lyric found</ComboboxEmpty>
          <ComboboxList>
            {(option: LyricOption) => (
              <ComboboxItem key={option.value} value={option}>
                {option.label}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
  )
}
