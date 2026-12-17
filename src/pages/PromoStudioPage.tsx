import { useCallback, useEffect, useRef, useState } from "react"
import { Download, Pause, Play, RotateCcw, X } from "lucide-react"
import { PageHeader } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { notify } from "@/components/ui/notification-toast"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { Slider } from "@/components/ui/slider"
import {
  PROMO_FPS,
  PROMO_HEIGHT,
  PROMO_WIDTH,
  type PromoThemeMode,
} from "@/lib/promo-studio/palette"
import {
  DEFAULT_SEARCH_CONFIG,
  MIN_TOAST_ZOOM,
  drawSearchImportScene,
  searchBeats,
  type SearchSceneConfig,
} from "@/lib/promo-studio/scene-search"
import {
  DEFAULT_UPLOAD_CONFIG,
  UPLOAD_BEATS,
  drawUploadLrcScene,
  type UploadSceneConfig,
} from "@/lib/promo-studio/scene-upload"
import { loadPromoFonts, renderPromoMp4 } from "@/lib/promo-studio/export-mp4"
import { MAX_TOAST_ZOOM, type PromoAssets } from "@/lib/promo-studio/ui-primitives"

type SceneId = "search-import" | "upload-lrc"

const SCENE_OPTIONS = [
  { value: "search-import", label: "1 · Search & import" },
  { value: "upload-lrc", label: "2 · Upload audio & .lrc" },
] as const

const THEME_OPTIONS = [
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
] as const

function TextField({
  id,
  label,
  value,
  onChange,
  className,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  className?: string
}) {
  return (
    <Field className={className}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  )
}

function SliderField({
  id,
  label,
  value,
  min,
  max,
  step = 0.01,
  suffix = "×",
  digits = 2,
  hint,
  onChange,
  className,
}: {
  id: string
  label: string
  value: number
  min: number
  max: number
  step?: number
  suffix?: string
  digits?: number
  hint?: string
  onChange: (value: number) => void
  className?: string
}) {
  return (
    <Field className={className}>
      <div className="flex items-baseline justify-between gap-2">
        <FieldLabel id={`${id}-label`}>{label}</FieldLabel>
        <span className="text-sm text-muted-foreground tabular-nums">
          {value.toFixed(digits)}
          {suffix}
        </span>
      </div>
      <Slider
        aria-labelledby={`${id}-label`}
        min={min}
        max={max}
        step={step}
        value={[Math.min(max, Math.max(min, value))]}
        onValueChange={(vals) => onChange(Number(Array.isArray(vals) ? vals[0] : vals))}
      />
      {hint ? <FieldDescription>{hint}</FieldDescription> : null}
    </Field>
  )
}

function formatClock(seconds: number) {
  return `${seconds.toFixed(1)}s`
}

export function PromoStudioPage() {
  const [scene, setScene] = useState<SceneId>("search-import")
  const [theme, setTheme] = useState<PromoThemeMode>("dark")
  const [searchCfg, setSearchCfg] = useState<SearchSceneConfig>(DEFAULT_SEARCH_CONFIG)
  const [uploadCfg, setUploadCfg] = useState<UploadSceneConfig>(DEFAULT_UPLOAD_CONFIG)

  const [playing, setPlaying] = useState(true)
  const [time, setTime] = useState(0)
  const [exportProgress, setExportProgress] = useState<number | null>(null)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const assetsRef = useRef<PromoAssets>({ logo: null })
  const abortRef = useRef<AbortController | null>(null)
  const timeRef = useRef(0)

  const duration =
    scene === "search-import" ? searchCfg.totalDuration : uploadCfg.totalDuration

  const drawAt = useCallback(
    (ctx: CanvasRenderingContext2D, t: number) => {
      if (scene === "search-import") {
        drawSearchImportScene(ctx, t, { ...searchCfg, theme }, assetsRef.current)
      } else {
        drawUploadLrcScene(ctx, t, { ...uploadCfg, theme }, assetsRef.current)
      }
    },
    [scene, searchCfg, uploadCfg, theme]
  )

  // Load brand logo & fonts once
  useEffect(() => {
    let cancelled = false
    const img = new Image()
    img.src = "/logo-orange-small.png"
    img.onload = () => {
      if (!cancelled) {
        assetsRef.current = { logo: img }
        const ctx = canvasRef.current?.getContext("2d")
        if (ctx) drawAt(ctx, timeRef.current)
      }
    }
    void loadPromoFonts().then(() => {
      if (!cancelled) {
        const ctx = canvasRef.current?.getContext("2d")
        if (ctx) drawAt(ctx, timeRef.current)
      }
    })
    return () => {
      cancelled = true
    }
  }, [drawAt])

  // Paint current frame whenever paused/scrubbed or config changes
  useEffect(() => {
    timeRef.current = time
    const ctx = canvasRef.current?.getContext("2d")
    if (ctx) drawAt(ctx, time)
  }, [time, drawAt])

  // 60fps animation loop while playing
  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const next = timeRef.current + dt
      const wrapped = next >= duration ? 0 : next
      timeRef.current = wrapped
      setTime(wrapped)
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [playing, duration])

  function selectScene(next: SceneId) {
    setScene(next)
    timeRef.current = 0
    setTime(0)
    setPlaying(true)
  }

  function resetCurrent() {
    if (scene === "search-import") setSearchCfg(DEFAULT_SEARCH_CONFIG)
    else setUploadCfg(DEFAULT_UPLOAD_CONFIG)
    setTheme("dark")
    timeRef.current = 0
    setTime(0)
  }

  async function handleExport() {
    if (exportProgress !== null) {
      abortRef.current?.abort()
      setExportProgress(null)
      return
    }
    setPlaying(false)
    setExportProgress(0)
    const controller = new AbortController()
    abortRef.current = controller
    try {
      const { blob, extension } = await renderPromoMp4({
        duration,
        fps: PROMO_FPS,
        draw: drawAt,
        onProgress: (r) => setExportProgress(r),
        signal: controller.signal,
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `sonetopia-${scene}-1080x1920-60fps.${extension}`
      a.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
      notify.success("Video exported")
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === "AbortError")) {
        notify.error(cause instanceof Error ? cause.message : "Could not export the video")
      }
    } finally {
      setExportProgress(null)
    }
  }

  const beats = scene === "search-import" ? searchBeats(searchCfg) : UPLOAD_BEATS
  const exporting = exportProgress !== null
  const setSearch = (patch: Partial<SearchSceneConfig>) => setSearchCfg((c) => ({ ...c, ...patch }))
  const setUpload = (patch: Partial<UploadSceneConfig>) => setUploadCfg((c) => ({ ...c, ...patch }))

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <PageHeader
        title="Promo studio"
        description="Render vertical promo videos (1080×1920, 60 fps) of the app in action."
      >
        <Button variant="outline" onClick={resetCurrent} disabled={exporting}>
          <RotateCcw />
          Reset
        </Button>
        <Button onClick={handleExport} variant={exporting ? "outline" : "default"}>
          {exporting ? (
            <>
              <X />
              Cancel export
            </>
          ) : (
            <>
              <Download />
              Export MP4
            </>
          )}
        </Button>
      </PageHeader>

      <div className="grid items-start gap-6 lg:grid-cols-[360px_1fr]">
        <section aria-label="Preview" className="flex flex-col gap-3 lg:sticky lg:top-[4.5rem]">
          {/* Height-capped so the transport controls stay on screen on short windows */}
          <div
            className="mx-auto aspect-[9/16] max-w-full overflow-hidden rounded-2xl bg-black shadow-lg ring-1 ring-foreground/10"
            style={{ height: "min(640px, calc(100svh - 19rem))", minHeight: 320 }}
          >
            <canvas
              ref={canvasRef}
              width={PROMO_WIDTH}
              height={PROMO_HEIGHT}
              role="img"
              aria-label="Promo video preview"
              className="size-full object-contain"
            />
          </div>

          <Card size="sm" className="mx-auto w-full max-w-[360px]">
            <CardContent className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setPlaying((p) => !p)}
                  disabled={exporting}
                  aria-label={playing ? "Pause" : "Play"}
                >
                  {playing ? <Pause /> : <Play />}
                </Button>
                <Slider
                  className="flex-1"
                  aria-label="Timeline"
                  min={0}
                  max={duration}
                  step={0.02}
                  value={[Math.min(time, duration)]}
                  disabled={exporting}
                  onValueChange={(vals) => {
                    setPlaying(false)
                    setTime(Number(Array.isArray(vals) ? vals[0] : vals))
                  }}
                />
                <span className="w-[5.5rem] text-right text-xs text-muted-foreground tabular-nums">
                  {formatClock(time)} / {formatClock(duration)}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Jump to moment">
                {beats.map((b) => (
                  <Button
                    key={b.label}
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={exporting}
                    onClick={() => {
                      setPlaying(false)
                      setTime(b.t)
                    }}
                  >
                    {b.label}
                    <span className="text-muted-foreground tabular-nums">{formatClock(b.t)}</span>
                  </Button>
                ))}
              </div>

              {exporting ? (
                <div className="flex flex-col gap-1.5" role="status">
                  <div
                    role="progressbar"
                    aria-label="Export progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round((exportProgress ?? 0) * 100)}
                    className="h-1.5 overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className="h-full bg-primary transition-[width] duration-200"
                      style={{ width: `${Math.round((exportProgress ?? 0) * 100)}%` }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Rendering {Math.round((exportProgress ?? 0) * 100)}% · keep this tab open
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </section>

        <section aria-label="Settings" className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedControl
              aria-label="Scene"
              value={scene}
              onValueChange={selectScene}
              options={SCENE_OPTIONS}
            />
            <SegmentedControl
              aria-label="App theme in the video"
              value={theme}
              onValueChange={setTheme}
              options={THEME_OPTIONS}
            />
          </div>

          {scene === "search-import" ? (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>Content</CardTitle>
                  <CardDescription>What the viewer sees being typed and imported.</CardDescription>
                </CardHeader>
                <CardContent>
                  <FieldGroup className="grid gap-4 sm:grid-cols-3">
                    <TextField
                      id="search-query"
                      className="sm:col-span-3"
                      label="Search query"
                      value={searchCfg.query}
                      onChange={(query) => setSearch({ query })}
                    />
                    <TextField
                      id="search-title"
                      className="sm:col-span-3"
                      label="Song title (results and toast)"
                      value={searchCfg.resultTitle}
                      onChange={(resultTitle) => setSearch({ resultTitle })}
                    />
                    <TextField
                      id="search-artist"
                      label="Artist"
                      value={searchCfg.artist}
                      onChange={(artist) => setSearch({ artist })}
                    />
                    <TextField
                      id="search-source"
                      label="Source badge"
                      value={searchCfg.sourceLabel}
                      onChange={(sourceLabel) => setSearch({ sourceLabel })}
                    />
                    <TextField
                      id="search-duration"
                      label="Song length"
                      value={searchCfg.durationLabel}
                      onChange={(durationLabel) => setSearch({ durationLabel })}
                    />
                  </FieldGroup>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Timing & camera</CardTitle>
                  <CardDescription>
                    Everything is drawn as vectors at 1080×1920, so text stays sharp at any zoom.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <FieldGroup className="grid gap-5 sm:grid-cols-2">
                    <SliderField
                      id="search-loading"
                      label="Loading toast"
                      value={searchCfg.loadingSeconds}
                      min={0.3}
                      max={3}
                      step={0.05}
                      suffix="s"
                      onChange={(loadingSeconds) => setSearch({ loadingSeconds })}
                    />
                    <SliderField
                      id="search-zoom"
                      label="Success toast zoom"
                      value={searchCfg.toastZoom}
                      min={MIN_TOAST_ZOOM}
                      max={MAX_TOAST_ZOOM}
                      hint={`Up to ${MAX_TOAST_ZOOM.toFixed(2)}×. Beyond that the toast would be cropped at the edges.`}
                      onChange={(toastZoom) => setSearch({ toastZoom })}
                    />
                  </FieldGroup>
                </CardContent>
              </Card>
            </>
          ) : (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>Files</CardTitle>
                  <CardDescription>The two files dragged in from the desktop.</CardDescription>
                </CardHeader>
                <CardContent>
                  <FieldGroup className="grid gap-4 sm:grid-cols-2">
                    <TextField
                      id="upload-audio-name"
                      label="Audio file name"
                      value={uploadCfg.audioFileName}
                      onChange={(audioFileName) => setUpload({ audioFileName })}
                    />
                    <TextField
                      id="upload-audio-size"
                      label="Audio file size"
                      value={uploadCfg.audioSizeLabel}
                      onChange={(audioSizeLabel) => setUpload({ audioSizeLabel })}
                    />
                    <TextField
                      id="upload-lrc-name"
                      label="Lyrics file name"
                      value={uploadCfg.lyricsFileName}
                      onChange={(lyricsFileName) => setUpload({ lyricsFileName })}
                    />
                    <TextField
                      id="upload-lrc-snippet"
                      label="Lyrics preview line"
                      value={uploadCfg.lyricsPreviewLine}
                      onChange={(lyricsPreviewLine) => setUpload({ lyricsPreviewLine })}
                    />
                  </FieldGroup>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Track details</CardTitle>
                  <CardDescription>Shown in the draft card and the success toast.</CardDescription>
                </CardHeader>
                <CardContent>
                  <FieldGroup className="grid gap-4 sm:grid-cols-3">
                    <TextField
                      id="upload-title"
                      label="Title"
                      value={uploadCfg.trackTitle}
                      onChange={(trackTitle) => setUpload({ trackTitle })}
                    />
                    <TextField
                      id="upload-artist"
                      label="Artist"
                      value={uploadCfg.artist}
                      onChange={(artist) => setUpload({ artist })}
                    />
                    <TextField
                      id="upload-kind"
                      label="Type"
                      value={uploadCfg.kindLabel}
                      onChange={(kindLabel) => setUpload({ kindLabel })}
                    />
                  </FieldGroup>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Camera</CardTitle>
                  <CardDescription>
                    Everything is drawn as vectors at 1080×1920, so text stays sharp at any zoom.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <SliderField
                    id="upload-follow"
                    label="Follow zoom"
                    value={uploadCfg.followZoom}
                    min={1.05}
                    max={1.6}
                    hint="How close the camera gets while it follows the dragged files."
                    onChange={(followZoom) => setUpload({ followZoom })}
                  />
                </CardContent>
              </Card>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
