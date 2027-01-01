import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import {
  ArrowRight,
  Download,
  Heart,
  LoaderCircle,
  Pause,
  Play,
  Share2,
  Shuffle,
  TriangleAlert,
} from "lucide-react"
import { cn } from "cn"
import { getAudio, mediaUrl } from "@/api/audio"
import winningSonArt from "@/assets/winning-son.jpg"
import { ExportLyricList } from "@/components/player/ExportLyricList"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirmation-dialog"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { useRestored } from "@/hooks/use-stage"
import { ANIMATED_THEMES } from "@/lib/animated-lyrics"
import { useCoverUrl } from "@/lib/covers"
import { newSeed } from "@/lib/fusion/random"
import { seedOf } from "@/lib/fusion/roll"
import { formatDuration, type Track } from "@/lib/library"
import { activeLineIndex, type LyricLine } from "@/lib/lyrics"
import { SUPPORT_LINKS } from "@/lib/support"
import { loadImage } from "@/lib/video-export/frame-kit"
import {
  GRIDS,
  RESOLUTIONS,
  closingOf,
  drawFrame,
  hasWatermark,
  loadFrameFonts,
  releaseFrames,
  sizeOf,
  type ExportThemeId,
  type FrameAssets,
  type Ratio,
  type ResolutionId,
} from "@/lib/video-export/frames"
import {
  endingIndex,
  hasOpening,
  longEnough,
  rangeOf,
  tapLine,
  wholeSong,
  type Selection,
} from "@/lib/video-export/lyric-range"
import {
  MIN_CLIP_SECONDS,
  clampRange,
  type ClipRange,
} from "@/lib/video-export/range"
import { pickMimeType, recordClip } from "@/lib/video-export/record"
import { loudnessAt } from "@/lib/video-export/fade"
import { saveExport } from "@/lib/video-export/store"
import { t, useLang, type Message } from "@/lib/i18n"

const DEFAULT_CLIP_SECONDS = 30
/** The very first second of a video says little about it: the title is still being written. */
const OPENING_PREVIEW_AT = 2
/**
 * On a desktop the two sides are as tall as each other, so the screen never needs to scroll. The
 * dialog is at most 92svh tall; 17rem is what the header, the status line and the footer take. It
 * is the same size for both shapes, or it would jump whenever the other one is picked.
 */
const DESKTOP_HEIGHT = "md:h-[min(max(calc(92svh_-_17rem),15rem),640px)]"
/** Wider in a tall window: a wide preview needs that to be as tall as its side (23.5rem is the rest). */
const DESKTOP_WIDTH = "md:max-w-[clamp(56rem,calc((92svh_-_21.5rem)*1.7778_+_23.5rem),68rem)]"
/**
 * A tall preview fills its side and gets its width from the height. A wide one is far shorter, so
 * the settings go under it (4.5rem with the gap), and the lyrics get at least 20rem next to it.
 */
const DESKTOP_LAYOUT: Record<Ratio, string> = {
  "9:16": cn(
    "md:grid-cols-[min(max(calc((92svh_-_17rem)*0.5625),8.4375rem),360px)_minmax(0,1fr)]",
    "md:grid-rows-[auto_auto_minmax(0,1fr)]",
    "md:[grid-template-areas:'preview_clip'_'preview_settings'_'preview_lyrics']"
  ),
  "16:9": cn(
    "md:grid-cols-[min(max(calc((92svh_-_21.5rem)*1.7778),18.5rem),max(58%,calc(100%_-_21.5rem)))_minmax(0,1fr)]",
    "md:grid-rows-[auto_minmax(0,1fr)]",
    "md:[grid-template-areas:'preview_clip'_'preview_lyrics']"
  ),
}
/** A wide preview shares its side with the settings: they start where the picture ends. */
const DESKTOP_SETTINGS: Record<Ratio, string> = {
  "9:16": "md:[grid-area:settings]",
  "16:9": "md:mt-[calc(56.25%_+_1rem)] md:self-start md:[grid-area:preview]",
}
/** Fits the picture in the pane, by its height or by its width. */
const PREVIEW_SHAPE: Record<Ratio, string> = {
  "9:16": "aspect-9/16 h-full max-h-full max-w-full",
  "16:9": "aspect-video max-h-full w-full",
}

const TABS = [
  { value: "options", label: "Options" },
  { value: "export", label: "Export" },
] as const
type Tab = (typeof TABS)[number]["value"]

/** What was playing when the dialog opened; it stays put even if the queue moves on. */
export type ExportJob = {
  track: Track
  lines: LyricLine[]
  position: number
  duration: number
  theme: string
}

/** `formatDuration` has no words for the very start. */
const formatTime = (seconds: number) => (seconds > 0 ? formatDuration(seconds) : "0:00")

/** Starts at the line being sung, so the clip does not open mid-sentence. */
function initialRange({ lines, position, duration }: ExportJob): ClipRange {
  const active = activeLineIndex(lines, position)
  const from = active >= 0 ? Math.floor(lines[active].time) : 0
  const start = Math.max(0, Math.min(from, duration - DEFAULT_CLIP_SECONDS))
  return [start, Math.min(duration, start + DEFAULT_CLIP_SECONDS)]
}

type Saved = {
  trackId: string
  /** The clip of a song without timed lyrics, which the slider sets. */
  range: ClipRange
  /** The lines picked in a song with timed lyrics. */
  selection: Selection | null
  /** Set once the scenes have been shuffled; until then the video has the ones that were on screen. */
  seed: number | null
}

/** The choices outlive the dialog, so closing it by accident costs nothing. */
let saved: Saved | null = null

function restore(job: ExportJob): Saved {
  if (saved?.trackId === job.track.id) return saved
  saved = { trackId: job.track.id, range: initialRange(job), selection: null, seed: null }
  return saved
}

function remember(patch: Partial<Omit<Saved, "trackId">>) {
  if (saved) saved = { ...saved, ...patch }
}

/** What was picked last time, so it does not have to be chosen again for every video. */
let savedRatio: Ratio = "9:16"
let savedResolution: ResolutionId = "1080p"
let savedLogo = true

const RATIO_OPTIONS: { value: Ratio; label: string }[] = [
  { value: "9:16", label: "9:16" },
  { value: "16:9", label: "16:9" },
]
const RATIO_NAME: Record<Ratio, Message> = { "9:16": "Phone", "16:9": "Desktop" }
const RESOLUTION_OPTIONS = RESOLUTIONS.map(({ id }) => ({ value: id, label: id }))

export function ExportVideoDialog({
  job,
  onClose,
}: {
  job: ExportJob | null
  onClose: () => void
}) {
  useLang()
  // an export in progress is lost when the dialog closes, so closing it asks first
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)

  function close() {
    setBusy(false)
    setConfirming(false)
    onClose()
  }

  function changeBusy(next: boolean) {
    setBusy(next)
    // an export that finishes while the question is open makes the question pointless
    if (!next) setConfirming(false)
  }

  return (
    <Dialog
      open={job !== null}
      onOpenChange={(open, details) => {
        if (open) return
        if (busy) {
          details.cancel()
          setConfirming(true)
          return
        }
        close()
      }}
      disablePointerDismissal
    >
      <DialogContent
        className={cn(
          "flex h-[92svh] max-h-[92svh] flex-col overflow-hidden md:h-auto",
          DESKTOP_WIDTH
        )}
      >
        <DialogHeader className="shrink-0">
          <DialogTitle>{t("Export video")}</DialogTitle>
          <DialogDescription className="truncate">
            {job
              ? `${job.track.title} · ${ANIMATED_THEMES.find((item) => item.id === job.theme)?.label ?? ""}`
              : null}
          </DialogDescription>
        </DialogHeader>
        {job ? (
          <ExportBody key={job.track.id} job={job} onBusyChange={changeBusy} onClose={close} />
        ) : null}
        {/* inside the dialog, so the two know they are stacked */}
        <ConfirmDialog
          open={confirming && busy}
          onOpenChange={setConfirming}
          variant="destructive"
          icon={<TriangleAlert />}
          title={t("Stop exporting?")}
          description={t("The video is not finished. Closing now throws the progress away and you will have to start over.")}
          confirmLabel={t("Stop and close")}
          cancelLabel={t("Keep exporting")}
          overlayClassName="bg-black/50 supports-backdrop-filter:backdrop-blur-sm"
          onConfirm={close}
        />
      </DialogContent>
    </Dialog>
  )
}

/** A setting with a few fixed options, and what the picked one means next to its name. */
function Choice<T extends string>({
  label,
  note,
  ...control
}: {
  label: string
  note: string
  value: T
  onValueChange: (value: T) => void
  options: readonly { value: T; label: string }[]
  disabled: boolean
}) {
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
        <span>{label}</span>
        <span className="tabular-nums">{note}</span>
      </div>
      <SegmentedControl aria-label={label} className="flex w-full" {...control} />
    </div>
  )
}

/** For a phone: there the links of the strip would crowd the line above them. */
function SupportMenu({ wide, align }: { wide: boolean; align: "start" | "end" }) {
  useLang()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" className={cn("md:hidden", wide && "col-span-2")} />}
      >
        <Heart className="text-primary" />
        {wide ? t("Support Sonetopia") : t("Support")}
      </DropdownMenuTrigger>
      {/* always as wide as the row: half of it would cut the line above in two */}
      <DropdownMenuContent
        side="top"
        align={align}
        className={cn(!wide && "w-[calc(var(--anchor-width)*2+--spacing(2))]")}
      >
        {SUPPORT_LINKS.map((link) => (
          <DropdownMenuItem
            key={link.id}
            render={<a href={link.url} target="_blank" rel="noopener noreferrer" />}
          >
            {link.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

type Status =
  | { kind: "idle" }
  | { kind: "preparing" }
  | { kind: "recording"; progress: number; realtime: boolean }
  | { kind: "done"; url: string; file: File; stored: boolean | null }
  | { kind: "error"; message: string }

function ExportBody({
  job,
  onBusyChange,
  onClose,
}: {
  job: ExportJob
  onBusyChange: (busy: boolean) => void
  onClose: () => void
}) {
  useLang()
  const { track, lines, duration } = job
  const canvasRef = useRef<HTMLCanvasElement>(null)
  // renders again when the preview has come back empty, and every render draws it
  useRestored(canvasRef)
  const abortRef = useRef<AbortController | null>(null)
  const audioRef = useRef<AudioBuffer | null>(null)
  const coverUrl = useCoverUrl(track)
  const [initial] = useState(() => restore(job))
  // Fixed when the dialog opens, so one video never flips colours halfway through.
  const [dark] = useState(() => document.documentElement.classList.contains("dark"))
  // the video uses whichever theme is playing; change it in the player to export another
  const theme: ExportThemeId = ANIMATED_THEMES.find((item) => item.id === job.theme)?.id ?? "winning-son"
  const [sliderRange, setSliderRange] = useState<ClipRange>(initial.range)
  const [selection, setSelection] = useState<Selection | null>(initial.selection)
  const [previewAt, setPreviewAt] = useState(initial.range[0])
  const [seed, setSeed] = useState(() => initial.seed ?? seedOf(track.id))
  const hasLyrics = lines.some((line) => line.text.trim() !== "")
  const [assets, setAssets] = useState<FrameAssets | null>(null)
  const [status, setRawStatus] = useState<Status>({ kind: "idle" })
  const [tab, setTab] = useState<Tab>("options")
  const [resolution, setResolution] = useState<ResolutionId>(savedResolution)
  const [ratio, setRatio] = useState<Ratio>(savedRatio)
  const [showLogo, setShowLogo] = useState(savedLogo)
  const size = sizeOf(resolution, ratio)
  const grid = GRIDS[ratio]
  const [previewing, setPreviewing] = useState(false)
  const previewRef = useRef<HTMLAudioElement | null>(null)
  const frameRef = useRef<(time: number) => void>(() => {})
  const rafRef = useRef(0)
  const supported = typeof VideoEncoder !== "undefined" || pickMimeType() !== null
  const busy = status.kind === "preparing" || status.kind === "recording"
  // a song with timed lyrics is cut by the lines picked; one without is cut by the slider
  const range: ClipRange | null = hasLyrics
    ? selection
      ? rangeOf(lines, selection, duration)
      : null
    : sliderRange
  const ready = range !== null && longEnough(range)
  const [start, end] = range ?? [0, 0]
  const clip = range ? { last: selection?.last ?? lines.length - 1, end } : undefined
  // a theme can close the video with a scene of its own, after the clip
  const closing = clip
    ? closingOf({
        theme,
        lines,
        duration,
        title: track.title,
        artist: track.artist,
        clip,
        cover: assets?.cover ?? null,
      })
    : { end, fade: 0 }
  const extra = Math.round(closing.end - end)
  const playing = Math.max(0, activeLineIndex(lines, job.position))

  /** Tells the dialog around this whether an export is running, since closing it then loses it. */
  function setStatus(next: Status) {
    setRawStatus(next)
    onBusyChange(next.kind === "preparing" || next.kind === "recording")
  }

  useEffect(() => {
    // closing the tab or reloading would lose the video too
    if (!busy) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [busy])

  useEffect(() => {
    let stale = false
    void Promise.all([
      loadImage(winningSonArt),
      loadImage("/favicon.svg"),
      loadImage(coverUrl),
      loadFrameFonts(`${track.title}${track.artist}${lines.map((line) => line.text).join("")}`, theme),
    ]).then(([art, logo, cover]) => {
      if (!stale) setAssets({ art, logo, cover })
    })
    return () => {
      stale = true
    }
  }, [coverUrl, lines, track.title, track.artist, theme])

  const frame = (time: number, canvas = canvasRef.current) => {
    const ctx = canvas?.getContext("2d")
    if (!ctx || !assets) return
    drawFrame(ctx, {
      theme,
      ratio,
      lines,
      time,
      duration,
      title: track.title,
      artist: track.artist,
      clip,
      seed,
      showLogo,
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

  // the first picked line, or where the song was playing; a moment is added below
  const pickedAt = selection ? (lines[selection.first]?.time ?? OPENING_PREVIEW_AT) : job.position
  const shownAt = hasLyrics ? pickedAt : previewAt
  useEffect(() => {
    // a moment into the line, so the preview shows it after its entrance
    if (!previewing && (status.kind === "idle" || status.kind === "error")) frame(shownAt + 0.3)
  })

  useEffect(
    () => () => {
      abortRef.current?.abort()
      cancelAnimationFrame(rafRef.current)
      previewRef.current?.pause()
      releaseFrames()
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
        if (!url) throw new Error(t("Could not resolve the audio URL"))
        previewRef.current = new Audio(url)
      }
      const audio = previewRef.current
      audio.currentTime = start
      audio.volume = 1
      await audio.play()
      setPreviewing(true)
      /** When the song was over; the video can go on after it. */
      let silentSince: number | null = null
      const tick = (now: number) => {
        if (audio.ended) silentSince ??= now
        const time = audio.currentTime + (silentSince === null ? 0 : (now - silentSince) / 1000)
        if (time >= closing.end) {
          stopPreview()
          return
        }
        // iPhones ignore this: there only the video itself fades out
        audio.volume = loudnessAt(time, closing.end, closing.fade)
        frameRef.current(time)
        rafRef.current = requestAnimationFrame(tick)
      }
      rafRef.current = requestAnimationFrame(tick)
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : t("Could not play the preview")
      setStatus({ kind: "error", message })
    }
  }

  /** Anything that changes the clip also discards a finished video, which no longer matches. */
  function edited() {
    stopPreview()
    setStatus({ kind: "idle" })
  }

  function changeRange(next: ClipRange, at: number) {
    edited()
    setPreviewAt(at)
    setSliderRange(next)
    remember({ range: next })
  }

  function pickSelection(next: Selection | null) {
    edited()
    setSelection(next)
    remember({ selection: next })
  }

  function shuffleScenes() {
    edited()
    const next = newSeed()
    setSeed(next)
    remember({ seed: next })
  }

  function pickRatio(next: Ratio) {
    edited()
    savedRatio = next
    setRatio(next)
  }

  function pickLogo(next: boolean) {
    edited()
    savedLogo = next
    setShowLogo(next)
  }

  function pickResolution(next: ResolutionId) {
    savedResolution = next
    setResolution(next)
    setStatus({ kind: "idle" })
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
        if (!url) throw new Error(t("Could not resolve the audio URL"))
        const response = await fetch(url, { signal: controller.signal })
        if (!response.ok) throw new Error(t("Could not download the audio"))
        audioRef.current = await context.decodeAudioData(await response.arrayBuffer())
      }
      controller.signal.throwIfAborted()
      const canvas = canvasRef.current
      if (!canvas || !assets) throw new Error(t("The preview is not ready yet"))

      const { canRender, renderClip } = await import("@/lib/video-export/render")
      const fast = await canRender(size.width, size.height, size.bitrate, audioRef.current)
      controller.signal.throwIfAborted()

      let shown = -1
      const options = {
        canvas,
        bitrate: size.bitrate,
        buffer: audioRef.current,
        start,
        // the length the server knows can be a fraction more than what the file holds
        end: closing.end > end ? closing.end : Math.min(end, audioRef.current.duration),
        fade: closing.fade,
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
          canvas.width = grid.width
          canvas.height = grid.height
        }
      }
      const extension = blob.type.includes("mp4") ? "mp4" : "webm"
      const base = track.title.replace(/[\\/:*?"<>|]+/g, "").trim() || "sonetopia"
      const shape = ratio === "9:16" ? "" : `, ${ratio.replace(":", "x")}`
      const name = `${base} (${theme}, ${resolution}${shape}).${extension}`
      const file = new File([blob], name, { type: blob.type })
      setStatus({ kind: "done", file, url: URL.createObjectURL(blob), stored: null })
      const stored = await saveExport({
        trackId: track.id,
        title: track.title,
        artist: track.artist,
        theme,
        ratio,
        seconds: closing.end - start,
        name,
        blob,
        createdAt: Date.now(),
      })
      setRawStatus((current) => (current.kind === "done" ? { ...current, stored } : current))
    } catch (cause) {
      if (controller.signal.aborted) setStatus({ kind: "idle" })
      else {
        const message = cause instanceof Error ? cause.message : t("Export failed")
        setStatus({ kind: "error", message })
      }
    } finally {
      void context.close()
    }
  }


  const picking = hasLyrics && selection !== null
  const canShare = status.kind === "done" && Boolean(navigator.canShare?.({ files: [status.file] }))
  const progress = status.kind === "recording" ? status.progress : 0
  /** A finished video has up to four buttons, which take two rows on a phone. */
  const twoRows = status.kind === "done" && tab === "export"

  return (
    <>
      <SegmentedControl
        aria-label={t("Step")}
        value={tab}
        onValueChange={setTab}
        options={TABS.map((item) => ({ ...item, label: t(item.label) }))}
        className="flex w-full shrink-0 md:hidden"
      />

      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col gap-4 md:grid md:flex-none md:gap-x-6",
          DESKTOP_HEIGHT,
          DESKTOP_LAYOUT[ratio]
        )}
      >
        {/* On a phone the preview and the options take turns; on a desktop all of it shows at once. */}
        <div
          className={cn(
            "min-h-0 flex-1 items-start justify-center md:flex md:[grid-area:preview]",
            tab === "export" ? "flex" : "hidden"
          )}
        >
          {status.kind === "done" ? (
            <video
              src={status.url}
              controls
              playsInline
              className={cn("rounded-lg bg-black", PREVIEW_SHAPE[ratio])}
            />
          ) : null}
          <canvas
            ref={canvasRef}
            width={grid.width}
            height={grid.height}
            aria-label={t("Video preview")}
            className={
              status.kind === "done" ? "hidden" : cn("rounded-lg border", PREVIEW_SHAPE[ratio])
            }
          />
        </div>

        <div
          className={cn(
            "min-h-0 min-w-0 flex-1 flex-col gap-4 md:contents",
            tab === "options" ? "flex" : "hidden"
          )}
        >
          <div className="shrink-0 space-y-3 md:[grid-area:clip]">
            <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span className="truncate">
                {t("Theme: {theme}", { theme: ANIMATED_THEMES.find((item) => item.id === theme)?.label ?? "" })}
              </span>
              {hasWatermark(theme) ? (
                <label className="flex shrink-0 cursor-pointer items-center gap-2 has-data-disabled:cursor-not-allowed">
                  {t("Show logo")}
                  <Switch checked={showLogo} onCheckedChange={pickLogo} disabled={busy} />
                </label>
              ) : null}
            </div>
            {hasLyrics ? (
              <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm tabular-nums">
                {range ? (
                  <>
                    {formatTime(start)} – {formatTime(end)}
                    <span className="text-muted-foreground">
                      {" "}
                      · {t("{count}s", { count: Math.round(end - start) })}
                      {extra > 0 ? ` + ${t("{count}s ending", { count: extra })}` : ""}
                    </span>
                  </>
                ) : (
                  <span className="text-muted-foreground">{t("No lyrics picked yet")}</span>
                )}
              </p>
            ) : (
              <div className="space-y-3 rounded-lg bg-primary/10 px-3 py-3">
                <Slider
                  aria-label={t("Clip range")}
                  min={0}
                  max={Math.floor(duration)}
                  step={1}
                  value={sliderRange}
                  disabled={busy}
                  onValueChange={(value) => {
                    const next = clampRange(value as ClipRange, sliderRange, Math.floor(duration))
                    changeRange(next, next[0] !== start ? next[0] : next[1] - 1)
                  }}
                />
                <p className="flex justify-between text-xs text-muted-foreground tabular-nums">
                  <span>{formatTime(start)}</span>
                  <span>{t("{seconds}s selected", { seconds: Math.round(end - start) })}</span>
                  <span>{formatTime(end)}</span>
                </p>
              </div>
            )}
          </div>

          <div className={cn("grid shrink-0 grid-cols-[2fr_3fr] gap-3", DESKTOP_SETTINGS[ratio])}>
            <Choice
              label={t("Ratio")}
              note={t(RATIO_NAME[ratio])}
              value={ratio}
              onValueChange={pickRatio}
              options={RATIO_OPTIONS}
              disabled={busy}
            />
            <Choice
              label={t("Resolution")}
              note={`${size.width}×${size.height}`}
              value={resolution}
              onValueChange={pickResolution}
              options={RESOLUTION_OPTIONS}
              disabled={busy}
            />
          </div>

          {hasLyrics ? (
            // the list takes the room there is and never asks for more, however long the song
            <div className="flex min-h-0 flex-1 flex-col gap-2 md:contain-size md:[grid-area:lyrics]">
              <div className="flex h-6 items-center justify-between gap-3 text-xs text-muted-foreground">
                <span>
                  {!range
                    ? t("Tap lyrics to start the clip")
                    : ready
                      ? t("Tap a line again to unselect it")
                      : t("Select at least {count} seconds", { count: MIN_CLIP_SECONDS })}
                </span>
                {picking ? (
                  <Button variant="ghost" size="xs" disabled={busy} onClick={() => pickSelection(null)}>
                    {t("Clear")}
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="xs"
                    disabled={busy}
                    onClick={() => pickSelection(wholeSong(lines))}
                  >
                    {t("Whole song")}
                  </Button>
                )}
              </div>
              <ExportLyricList
                lines={lines}
                selection={selection}
                initialIndex={selection?.first ?? playing}
                hasOpening={hasOpening(lines)}
                endingIndex={endingIndex(lines, duration)}
                disabled={busy}
                onTap={(index) => pickSelection(tapLine(lines, selection, index, duration))}
              />
            </div>
          ) : null}
        </div>
      </div>

      {/* Full width, under both panes: in the narrow preview column the text wrapped, and its height was never counted in the dialog. On a phone it keeps the height of the longest status (the progress), so the preview does not resize when the export starts or ends; a finished video needs one line, and gives the rest to the second row of buttons. */}
      <div
        className={cn(
          "shrink-0 flex-col md:flex",
          tab === "export" ? cn("flex md:min-h-0", twoRows ? "min-h-9" : "min-h-[4.75rem]") : "hidden"
        )}
      >
        {!supported ? (
          <p role="alert" className="shrink-0 text-sm text-muted-foreground">
            {t("This browser cannot record video. Try a recent Chrome or Safari.")}
          </p>
        ) : status.kind === "error" ? (
          <p role="alert" className="shrink-0 text-sm text-destructive">
            {status.message}
          </p>
        ) : busy ? (
          <div className="shrink-0 space-y-2">
            <div
              role="progressbar"
              aria-label={t("Export progress")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              className="h-1.5 overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full rounded-full bg-primary transition-[width]"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="text-sm text-muted-foreground">
              {status.kind === "preparing"
                ? t("Preparing…")
                : status.realtime
                  ? t("Recording {percent}%. This takes as long as the clip.", { percent: status.progress })
                  : t("Creating video {percent}%", { percent: status.progress })}
            </p>
            <p className="flex items-start gap-1.5 text-xs font-medium text-foreground">
              <TriangleAlert className="mt-px size-3.5 shrink-0" />
              {t("Do not close this dialog until it is done. Keep this tab open and visible.")}
            </p>
          </div>
        ) : status.kind === "done" ? (
          // On a desktop a strip against the footer. Its padding goes into the gaps around it, so the
          // dialog is as tall as it was with only the line of text.
          <div className="shrink-0 text-sm text-muted-foreground md:-mx-4 md:-mt-1 md:-mb-4 md:flex md:justify-between md:gap-6 md:bg-primary/10 md:px-4 md:py-2.5">
            <p>
              {status.stored === false ? (
                t("This browser would not keep a copy, so download it now.")
              ) : status.stored ? (
                <>
                  {t("Saved in the app.")}{" "}
                  <Link
                    to="/exports"
                    onClick={onClose}
                    className="font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {t("See all exports")}
                  </Link>
                </>
              ) : (
                t("Saving a copy…")
              )}
            </p>
            {/* links instead of the support dialog: nothing opens on top of this one */}
            <p className="hidden items-center gap-x-3 md:flex">
              <Heart className="-mr-1 size-3.5 shrink-0 text-primary" />
              {t("Support Sonetopia")}
              {SUPPORT_LINKS.map((link) => (
                <a
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="relative font-medium text-primary underline-offset-4 after:absolute after:-inset-x-1.5 after:-inset-y-2 hover:underline"
                >
                  {link.label}
                </a>
              ))}
            </p>
          </div>
        ) : null}
      </div>

      {/* one row on a phone too: stacked buttons made the footer taller or shorter between steps */}
      <DialogFooter
        className={cn("shrink-0 flex-row justify-end", twoRows && "max-md:grid max-md:grid-cols-2")}
      >
        {busy ? (
          <Button variant="outline" onClick={() => abortRef.current?.abort()}>
            <LoaderCircle className="animate-spin" />
            {t("Cancel")}
          </Button>
        ) : (
          <>
            <Button
              className={cn("md:hidden", tab === "export" && "hidden")}
              disabled={!ready}
              onClick={() => setTab("export")}
            >
              {t("Next")}
              <ArrowRight />
            </Button>
            {/* on a phone these wait on the Export tab; a desktop shows both panes at once */}
            <div className={cn("contents", tab === "options" && "hidden md:contents")}>
              {theme === "fusion" ? (
                <Button variant="outline" disabled={!assets || !ready} onClick={shuffleScenes}>
                  <Shuffle />
                  <span className={cn(!twoRows && "sr-only sm:not-sr-only")}>
                    <span className={cn(twoRows && "max-md:hidden")}>{t("Shuffle scenes")}</span>
                    {twoRows ? <span className="md:hidden">{t("Shuffle")}</span> : null}
                  </span>
                </Button>
              ) : null}
              {status.kind === "done" ? (
                <>
                  {/* the others fill a row between them, or leave this one a row of its own */}
                  <SupportMenu
                    wide={canShare !== (theme === "fusion")}
                    align={theme === "fusion" ? "end" : "start"}
                  />
                  {canShare ? (
                    <Button
                      variant="outline"
                      onClick={() => void navigator.share({ files: [status.file] }).catch(() => {})}
                    >
                      <Share2 />
                      {t("Share")}
                    </Button>
                  ) : null}
                  <Button render={<a href={status.url} download={status.file.name} />}>
                    <Download />
                    {t("Download")}
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant="outline"
                    disabled={!assets || !ready}
                    onClick={() => (previewing ? stopPreview() : void startPreview())}
                  >
                    {previewing ? <Pause /> : <Play />}
                    {previewing ? t("Stop") : t("Preview")}
                  </Button>
                  <Button disabled={!supported || !assets || !ready} onClick={() => void startExport()}>
                    {t("Create video")}
                  </Button>
                </>
              )}
            </div>
          </>
        )}
      </DialogFooter>
    </>
  )
}
