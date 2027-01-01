import { lazy, Suspense, useCallback, useEffect, useRef, useState, type DragEvent } from "react"
import { Navigate, useNavigate, useSearchParams } from "react-router-dom"
import { cn } from "cn"
import {
  ChevronDown,
  Keyboard,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { SeekSlider } from "@/components/player/SeekSlider"
import { AudioCover, CoverPlayButton } from "@/components/shared"
import { QueueTrackActions } from "@/components/queue/QueueTrackActions"
import { LyricsPanel } from "@/components/player/LyricsPanel"
import { usePlayer } from "@/components/player/PlayerProvider"
import { ShareButton } from "@/components/player/ShareButton"
import { useShortcutsDialog } from "@/components/shortcuts/ShortcutsDialog"

const AnimatedLyricsView = lazy(() =>
  import("@/components/player/AnimatedLyricsView").then((m) => ({
    default: m.AnimatedLyricsView,
  }))
)
import { useAnimatedTheme } from "@/hooks/use-animated-theme"
import { exitFullscreen, useIsFullscreen } from "@/hooks/use-fullscreen"
import { useCurrentLyrics } from "@/hooks/use-current-lyrics"
import { artistName, formatDuration } from "@/lib/library"
import type { RepeatMode } from "@/lib/playback"
import { isNowPlayingPanel } from "@/lib/routes"
import { hasOpenOverlay } from "@/lib/shortcuts"
import { t, useLang, type Message } from "@/lib/i18n"

const REPEAT_LABEL: Record<RepeatMode, Message> = {
  off: "off",
  all: "all tracks",
  one: "this track",
}

const timeLabel = (seconds: number) => (seconds > 0 ? formatDuration(seconds) : "0:00")
const PANELS = [
  { value: "queue", label: "Queue" },
  { value: "lyrics", label: "Lyrics" },
  { value: "animated", label: "Animated" },
] as const

/** Double-tap on the left or right of the cover jumps this far. */
const DOUBLE_TAP_SEEK_SECONDS = 10
const DOUBLE_TAP_WINDOW_MS = 320

const QUEUE_ROW_HEIGHT = 60
const QUEUE_OVERSCAN = 6

/** Full-screen player route. Audio is owned by PlayerProvider, so it keeps playing across navigation. */
export function NowPlayingView() {
  useLang()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { openShortcuts } = useShortcutsDialog()
  const {
    current,
    currentIndex,
    isPlaying,
    position,
    duration,
    repeat,
    shuffle,
    queue,
    toggle,
    next,
    previous,
    seek,
    toggleShuffle,
    cycleRepeat,
    jumpTo,
    reorderQueue,
    clearQueue,
  } = usePlayer()
  const [scrub, setScrub] = useState<number | null>(null)
  const queueRef = useRef<HTMLUListElement>(null)
  const [queueScrollTop, setQueueScrollTop] = useState(0)
  const [queueViewportHeight, setQueueViewportHeight] = useState(480)
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  const lastTap = useRef<{ side: "back" | "forward"; at: number } | null>(null)
  const [seekFlash, setSeekFlash] = useState<{ side: "back" | "forward"; id: number } | null>(null)
  // The panel lives in the URL (`?panel=`), so a shortcut or a link can open it directly.
  const panelParam = searchParams.get("panel")
  const panel = isNowPlayingPanel(panelParam) ? panelParam : "queue"
  const setPanel = useCallback(
    (next: typeof panel) => setSearchParams({ panel: next }, { replace: true }),
    [setSearchParams]
  )
  const [theme, setTheme] = useAnimatedTheme()
  const [shareMenuUsed, setShareMenuUsed] = useState(false)
  // Loaded here once for the panels and the share button, so all of them agree.
  const lyrics = useCurrentLyrics(panel !== "queue" || shareMenuUsed)
  // Fullscreen on the animated panel is about the stage alone: no header, no side panel.
  const focusMode = useIsFullscreen() && panel === "animated"

  // Leaving this page must not leave the browser stuck in fullscreen.
  useEffect(() => exitFullscreen, [])

  // Index 0 means this page was the first entry in the session (reload, deep link). Changing the
  // panel replaces the entry, so its key changes while the index stays put.
  const close = useCallback(() => {
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1)
    else navigate("/", { replace: true })
  }, [navigate])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return
      // An open dialog or menu owns Escape.
      if (hasOpenOverlay()) return
      // Leaving fullscreen with Escape is the browser's job, not ours.
      if (document.fullscreenElement) return
      close()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [close])

  useEffect(() => {
    if (panel !== "queue") return
    const list = queueRef.current
    if (!list) return

    const frame = requestAnimationFrame(() => {
      setQueueViewportHeight(list.clientHeight)
      if (currentIndex < 0) return
      const target = currentIndex * QUEUE_ROW_HEIGHT - list.clientHeight / 2 + QUEUE_ROW_HEIGHT / 2
      list.scrollTop = Math.max(0, target)
      setQueueScrollTop(list.scrollTop)
    })
    const observer = new ResizeObserver(() => setQueueViewportHeight(list.clientHeight))
    observer.observe(list)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [currentIndex, panel])

  // Two taps (or clicks) in a row on the same side seek; works the same with a mouse.
  function handleSeekZone(side: "back" | "forward", now: number) {
    const previous = lastTap.current
    if (previous && previous.side === side && now - previous.at < DOUBLE_TAP_WINDOW_MS) {
      lastTap.current = null
      const delta = side === "back" ? -DOUBLE_TAP_SEEK_SECONDS : DOUBLE_TAP_SEEK_SECONDS
      const limit = duration > 0 ? duration : Number.POSITIVE_INFINITY
      seek(Math.min(limit, Math.max(0, position + delta)))
      setSeekFlash({ side, id: now })
      return
    }
    lastTap.current = { side, at: now }
  }

  // Nothing loaded (reload, or the queue was cleared): there is nothing to show here.
  if (!current) return <Navigate to="/" replace />

  const firstVisible = Math.floor(queueScrollTop / QUEUE_ROW_HEIGHT)
  const queueStart = Math.min(queue.length, Math.max(0, firstVisible - QUEUE_OVERSCAN))
  const queueEnd = Math.min(
    queue.length,
    queueStart + Math.ceil(queueViewportHeight / QUEUE_ROW_HEIGHT) + QUEUE_OVERSCAN * 2
  )
  const visibleQueue = queue.slice(queueStart, queueEnd)

  function handleDragStart(event: DragEvent<HTMLDivElement>, index: number) {
    setDraggingIndex(index)
    setDropIndex(index)
    event.dataTransfer.effectAllowed = "move"
    event.dataTransfer.setData("text/plain", String(index))
  }

  function handleDragOver(event: DragEvent<HTMLLIElement>, index: number) {
    if (draggingIndex === null) return
    event.preventDefault()
    event.dataTransfer.dropEffect = "move"
    if (dropIndex !== index) setDropIndex(index)
  }

  function handleDrop(event: DragEvent<HTMLLIElement>, index: number) {
    event.preventDefault()
    if (draggingIndex !== null) reorderQueue(draggingIndex, index)
    setDraggingIndex(null)
    setDropIndex(null)
  }

  function handleDragEnd() {
    setDraggingIndex(null)
    setDropIndex(null)
  }

  return (
    <div className="flex h-svh w-full flex-col overflow-hidden bg-background text-foreground">
      <h1 className="sr-only">{t("Now playing")}</h1>

      <header className={cn("flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2.5", focusMode && "hidden")}>
        {/* Not a link: this page is the player, and the close button is the way out. */}
        <div className="flex min-w-0 items-center gap-2">
          <img src="/logo-orange-small.png" alt="" className="size-7 shrink-0" />
          <span className="truncate font-heading text-sm font-semibold">Sonetopia</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Badge variant="outline" className="hidden sm:inline-flex">
            {queue.length > 0 ? t("{position} of {total} in queue", { position: currentIndex + 1, total: queue.length }) : t("Single track")}
          </Badge>
          <ShareButton
            lyricsState={lyrics.state}
            theme={theme}
            onRetry={lyrics.retry}
            onMenuOpen={() => setShareMenuUsed(true)}
          />
          <Button variant="ghost" size="icon-sm" aria-label={t("Keyboard shortcuts")} onClick={openShortcuts}>
            <Keyboard />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={t("Close full player")} onClick={close}>
            <ChevronDown />
          </Button>
        </div>
      </header>
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {panel === "animated" ? (
            <Suspense fallback={<div className="min-h-0 flex-1 bg-background" />}>
              <AnimatedLyricsView {...lyrics} theme={theme} setTheme={setTheme} />
            </Suspense>
          ) : (
            <section className="flex shrink-0 flex-col items-center justify-center gap-3 bg-linear-to-b from-accent/60 to-transparent p-4 text-center sm:gap-4 sm:p-6 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            <div className="relative flex w-full flex-col items-center gap-3 select-none sm:gap-4">
              <AudioCover
                track={current}
                className="size-24 shrink-0 rounded-2xl sm:size-36 lg:size-44"
              />

              <div className="w-full max-w-lg space-y-1">
                <h2 className="font-heading truncate text-lg font-semibold sm:text-xl">
                  {current.title}
                </h2>
                <p className="truncate text-sm text-muted-foreground">{artistName(current.artist)}</p>
              </div>

              {/* Invisible double-tap zones either side of the cover and title. */}
              {(["back", "forward"] as const).map((side) => (
                <div
                  key={side}
                  aria-hidden="true"
                  onClick={(event) => handleSeekZone(side, event.timeStamp)}
                  className={cn(
                    "absolute inset-y-0 grid w-[28%] touch-manipulation place-items-center",
                    side === "back" ? "left-0" : "right-0"
                  )}
                >
                  {seekFlash?.side === side ? (
                    <span
                      key={seekFlash.id}
                      onAnimationEnd={() => setSeekFlash(null)}
                      className="lyrics-seek-flash rounded-full bg-foreground/10 px-3 py-1.5 text-xs font-medium tabular-nums"
                    >
                      {side === "back" ? "−" : "+"}
                      {t("{count}s", { count: DOUBLE_TAP_SEEK_SECONDS })}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="w-full max-w-lg space-y-1.5">
              <SeekSlider
                className="w-full"
                aria-label={t("Playback position")}
                max={duration}
                value={scrub ?? position}
                onValueChange={(next) => {
                  setScrub(next)
                  seek(next)
                }}
                onValueCommitted={() => setScrub(null)}
              />
              <div className="flex justify-between text-[11px] tabular-nums text-muted-foreground">
                <span>{timeLabel(scrub ?? position)}</span>
                <span>{timeLabel(duration)}</span>
              </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-2">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("Shuffle")}
                aria-pressed={shuffle}
                className={cn(shuffle && "text-primary aria-pressed:hover:text-primary")}
                onClick={toggleShuffle}
              >
                <Shuffle className="size-5" />
              </Button>
              <Button variant="ghost" size="icon" aria-label={t("Previous track")} onClick={previous}>
                <SkipBack className="size-5" />
              </Button>
              <Button
                size="icon-lg"
                className="rounded-full p-5"
                aria-label={isPlaying ? t("Pause") : t("Play")}
                onClick={toggle}
              >
                {isPlaying ? <Pause className="size-6" /> : <Play className="size-6" />}
              </Button>
              <Button variant="ghost" size="icon" aria-label={t("Next track")} onClick={next}>
                <SkipForward className="size-5" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("Repeat: {mode}", { mode: t(REPEAT_LABEL[repeat]) })}
                aria-pressed={repeat !== "off"}
                className={cn(repeat !== "off" && "text-primary aria-pressed:hover:text-primary")}
                onClick={cycleRepeat}
              >
                {repeat === "one" ? <Repeat1 className="size-5" /> : <Repeat className="size-5" />}
              </Button>
            </div>
            </section>
          )}

          <aside
            className={cn(
              "flex min-h-0 flex-col border-t lg:w-96 lg:flex-none lg:border-t-0 lg:border-l",
              panel === "animated" ? "shrink-0" : "flex-1",
              focusMode && "hidden"
            )}
          >
            <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-3">
              <SegmentedControl
                aria-label={t("Side panel")}
                value={panel}
                onValueChange={setPanel}
                options={PANELS.map((item) => ({ ...item, label: t(item.label) }))}
              />
              {panel === "queue" && queue.length > 0 ? (
                <Button variant="ghost" size="xs" onClick={clearQueue}>
                  <X />
                  {t("Clear")}
                </Button>
              ) : null}
            </div>
            {panel === "lyrics" ? (
              <LyricsPanel {...lyrics} />
            ) : panel === "animated" ? (
              <div className="hidden min-h-0 flex-1 flex-col lg:flex">
                <LyricsPanel {...lyrics} />
              </div>
            ) : null}
            <ul
              hidden={panel !== "queue"}
              ref={queueRef}
              onScroll={(event) => setQueueScrollTop(event.currentTarget.scrollTop)}
              className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-2 pb-3"
            >
              {queue.length === 0 ? (
                <li className="px-2 py-8 text-center text-xs text-muted-foreground">
                  {t("Nothing queued yet. Add audio from your library or a playlist.")}
                </li>
              ) : (
                <>
                  {queueStart > 0 ? (
                    <li aria-hidden style={{ height: queueStart * QUEUE_ROW_HEIGHT }} />
                  ) : null}
                  {visibleQueue.map((track, offset) => {
                    const index = queueStart + offset
                    const active = index === currentIndex
                    const play = () => (active ? toggle() : jumpTo(index))
                    return (
                      <li
                        key={`${track.id}-${index}`}
                        aria-current={active ? "true" : undefined}
                        onDragOver={(event) => handleDragOver(event, index)}
                        onDrop={(event) => handleDrop(event, index)}
                        style={{ height: QUEUE_ROW_HEIGHT }}
                        className={cn(
                          "flex items-center gap-2 rounded-lg p-2 pr-0.5 hover:bg-accent/60",
                          active && "bg-accent/60",
                          draggingIndex === index && "opacity-50",
                          dropIndex === index && draggingIndex !== index && "ring-2 ring-primary/40"
                        )}
                      >
                        <CoverPlayButton
                          track={track}
                          playing={active && isPlaying}
                          onToggle={play}
                          className="size-10"
                        />
                        <div
                          draggable
                          onDragStart={(event) => handleDragStart(event, index)}
                          onDragEnd={handleDragEnd}
                          title={t("Drag to reorder")}
                          className="flex min-w-0 flex-1 cursor-grab select-none items-center gap-2 active:cursor-grabbing"
                        >
                          <div className="min-w-0 flex-1 flex flex-col gap-0.25 overflow-hidden">
                            <p className={cn("truncate text-sm", active && "font-medium text-primary")}>
                              {track.title}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {active ? (isPlaying ? t("Playing · ") : t("Paused · ")) : null}
                              {artistName(track.artist)}
                            </p>
                          </div>
                          <span className="text-xs tabular-nums text-muted-foreground">
                            {formatDuration(track.duration)}
                          </span>
                        </div>
                        <QueueTrackActions index={index} isLast={index === queue.length - 1} />
                      </li>
                    )
                  })}
                  {queueEnd < queue.length ? (
                    <li aria-hidden style={{ height: (queue.length - queueEnd) * QUEUE_ROW_HEIGHT }} />
                  ) : null}
                </>
              )}
            </ul>
          </aside>
        </div>
    </div>
  )
}
