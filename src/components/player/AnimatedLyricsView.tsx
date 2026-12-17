import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { cn } from "cn"
import {
  ChevronsUpDown,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SeekSlider } from "@/components/player/SeekSlider"
import { AudioCover } from "@/components/shared"
import { usePlayer } from "@/components/player/PlayerProvider"
import { LyricsPickerDialog } from "@/components/player/LyricsPickerDialog"
import { ExportVideoDialog, type ExportJob } from "@/components/player/ExportVideoDialog"
import { AnimatedLyricsStage } from "@/components/player/animated-lyrics/themes"
import {
  ANIMATED_THEMES,
  lineProgressAt,
  splitLyricSections,
  type AnimatedThemeId,
} from "@/lib/animated-lyrics"
import { formatDuration, useLibrary, type Track } from "@/lib/library"
import { activeLineIndex, useLyrics, type LyricLine } from "@/lib/lyrics"
import { loadJSON, saveJSON } from "@/lib/persist"
import { useSmoothPosition } from "@/lib/use-smooth-position"
import { useIdle } from "@/hooks/use-idle"
import { toggleFullscreen, useIsFullscreen } from "@/hooks/use-fullscreen"

const THEME_STORAGE_KEY = "sonetopia:lyrics-theme"
const ARROW_SEEK_SECONDS = 5
const DOCK_IDLE_MS = 3000
const timeLabel = (seconds: number) => (seconds > 0 ? formatDuration(seconds) : "0:00")

const SHORTCUTS = [
  { label: "Play / Pause", keys: "Space / K" },
  { label: "Seek ±5s", keys: "← →" },
  { label: "Prev / Next", keys: "J / L" },
  { label: "Switch theme", keys: "[ ]" },
  { label: "Fullscreen", keys: "F" },
] as const

function isThemeId(value: unknown): value is AnimatedThemeId {
  return ANIMATED_THEMES.some((item) => item.id === value)
}

/**
 * Owns the 60fps smoothed clock so only the stage re-renders every frame; themes that only
 * change on line boundaries skip the 60fps loop completely.
 */
function LiveStage({
  theme,
  continuous,
  lines,
  position,
  duration,
  isPlaying,
  track,
}: {
  theme: AnimatedThemeId
  continuous: boolean
  lines: LyricLine[]
  position: number
  duration: number
  isPlaying: boolean
  track: Track
}) {
  const smoothPosition = useSmoothPosition(position, isPlaying && continuous)
  const activeIndex = activeLineIndex(lines, smoothPosition)
  const lineProgress = continuous ? lineProgressAt(lines, activeIndex, smoothPosition, duration) : 0
  return (
    <AnimatedLyricsStage
      theme={theme}
      lines={lines}
      activeIndex={activeIndex}
      lineProgress={lineProgress}
      position={smoothPosition}
      track={track}
      isPlaying={isPlaying}
    />
  )
}

function StageMessage({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-sm text-muted-foreground">
      {children}
    </div>
  )
}

export function AnimatedLyricsView() {
  const { current, isPlaying, position, duration, toggle, next, previous, seek } = usePlayer()
  const { setTrackLyrics } = useLibrary()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [exportJob, setExportJob] = useState<ExportJob | null>(null)
  const exportOpen = exportJob !== null
  const [scrub, setScrub] = useState<number | null>(null)
  const [dockHovered, setDockHovered] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const isFullscreen = useIsFullscreen()
  const [theme, setTheme] = useState<AnimatedThemeId>(() => {
    const saved = loadJSON<unknown>(THEME_STORAGE_KEY, "winning-son")
    return isThemeId(saved) ? saved : "winning-son"
  })
  // The dock tucks away whenever idle inside this stage (even while paused, for clean
  // screenshots); never while hovered, scrubbing, or under an open menu/dialog.
  const dockHidden = useIdle(
    !pickerOpen && !menuOpen && !exportOpen && scrub === null && !dockHovered,
    DOCK_IDLE_MS,
    stageRef
  )
  const positionRef = useRef(position)

  useEffect(() => {
    saveJSON(THEME_STORAGE_KEY, theme)
  }, [theme])

  useEffect(() => {
    positionRef.current = position
  }, [position])

  const saveMatch = useCallback(
    (track: Track, recordId: number) => {
      void setTrackLyrics(track.id, { lrclibId: recordId, pinned: false }).catch(() => {
        // not critical: the match is simply looked up again next time
      })
    },
    [setTrackLyrics]
  )

  const { state, retry } = useLyrics(current, true, saveMatch)

  const syncedLines: LyricLine[] | null =
    state.status === "ready" &&
    state.lyrics &&
    state.lyrics.kind !== "instrumental" &&
    state.lyrics.kind !== "plain"
      ? state.lyrics.lines
      : null

  // Start of every verse/chorus after the first, in audio time, drawn as ticks on the slider.
  const sectionMarkers = useMemo(() => {
    if (!syncedLines) return undefined
    return splitLyricSections(syncedLines)
      .slice(1)
      .map((section) => syncedLines[section.indices[0]].time)
  }, [syncedLines])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
      if (pickerOpen || menuOpen || exportOpen) return
      const target = event.target as HTMLElement | null
      if (
        target?.closest(
          'input, textarea, select, [contenteditable="true"], [role="slider"], [role="menu"]'
        )
      ) {
        return
      }

      const key = event.key.toLowerCase()
      const run = (action: () => void) => {
        event.preventDefault()
        action()
      }
      const seekBy = (delta: number) => {
        const clamped = Math.min(duration || Infinity, Math.max(0, positionRef.current + delta))
        // Update ref immediately so rapid arrow taps accumulate before the next timeupdate.
        positionRef.current = clamped
        seek(clamped)
      }

      if (event.key === " ") {
        // On a focused button Space already clicks it.
        if (!target?.closest("button")) run(toggle)
      } else if (key === "k") {
        run(toggle)
      } else if (event.key === "ArrowLeft") {
        run(() => seekBy(-ARROW_SEEK_SECONDS))
      } else if (event.key === "ArrowRight") {
        run(() => seekBy(ARROW_SEEK_SECONDS))
      } else if (event.key === "[" || event.key === "]") {
        const step = event.key === "[" ? -1 : 1
        run(() =>
          setTheme((prev) => {
            const index = ANIMATED_THEMES.findIndex((item) => item.id === prev)
            const nextIndex = (index + step + ANIMATED_THEMES.length) % ANIMATED_THEMES.length
            return ANIMATED_THEMES[nextIndex].id
          })
        )
      } else if (key === "j") {
        run(previous)
      } else if (key === "l") {
        run(next)
      } else if (key === "f") {
        run(toggleFullscreen)
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [pickerOpen, menuOpen, exportOpen, toggle, previous, next, seek, duration])

  if (!current) return null

  const themeMeta = ANIMATED_THEMES.find((item) => item.id === theme) ?? ANIMATED_THEMES[0]

  let stage: ReactNode
  if (state.status === "error") {
    stage = (
      <StageMessage>
        <p>
          {state.retryAt
            ? "LRCLIB is busy right now. Try again in a moment."
            : "Could not load lyrics."}
        </p>
        <Button variant="outline" size="sm" onClick={retry}>
          Try again
        </Button>
      </StageMessage>
    )
  } else if (state.status !== "ready") {
    stage = (
      <StageMessage>
        <LoaderCircle className="size-5 animate-spin" />
        <p>Looking for lyrics…</p>
      </StageMessage>
    )
  } else if (!state.lyrics) {
    stage = (
      <StageMessage>
        <p>No lyrics found for this track.</p>
        <Button variant="outline" size="sm" onClick={() => setPickerOpen(true)}>
          Search lyrics
        </Button>
      </StageMessage>
    )
  } else if (state.lyrics.kind === "instrumental") {
    stage = <StageMessage>This track is instrumental.</StageMessage>
  } else if (state.lyrics.kind === "plain") {
    stage = (
      <StageMessage>
        <p>Only unsynced lyrics are available for this track.</p>
        <p className="max-w-md text-xs">
          Animated Lyrics needs timestamped lyrics. You can search LRCLIB for a synced version.
        </p>
        <Button variant="outline" size="sm" onClick={() => setPickerOpen(true)}>
          Search synced lyrics
        </Button>
      </StageMessage>
    )
  } else {
    stage = (
      <LiveStage
        theme={theme}
        continuous={themeMeta.continuous}
        lines={state.lyrics.lines}
        position={scrub ?? position}
        duration={duration}
        isPlaying={isPlaying && scrub === null}
        track={current}
      />
    )
  }

  return (
    <div
      ref={stageRef}
      className={cn(
        "relative flex min-h-0 flex-1 flex-col overflow-hidden",
        dockHidden && "cursor-none"
      )}
    >
      {/* The stage always fills the whole area: the dock floats over it, so showing or
          hiding the dock never changes the theme's size. */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">{stage}</div>

      <div
        inert={dockHidden}
        onPointerEnter={() => setDockHovered(true)}
        onPointerLeave={() => setDockHovered(false)}
        className={cn(
          "absolute inset-x-0 bottom-0 border-t bg-background/95 px-4 py-3 backdrop-blur-md transition-[transform,opacity] duration-300 ease-out",
          dockHidden && "pointer-events-none translate-y-full opacity-0"
        )}
      >
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-2.5">
          <div className="flex items-center gap-2.5">
            <span className="w-9 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">
              {timeLabel(scrub ?? position)}
            </span>
            <div className="min-w-0 flex-1">
              <SeekSlider
                className="w-full"
                aria-label="Playback position"
                max={duration}
                value={scrub ?? position}
                markers={sectionMarkers}
                onValueChange={(nextPosition) => {
                  setScrub(nextPosition)
                  seek(nextPosition)
                }}
                onValueCommitted={() => setScrub(null)}
              />
            </div>
            <span className="w-9 shrink-0 text-[11px] tabular-nums text-muted-foreground">
              {timeLabel(duration)}
            </span>
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            {/* Track info */}
            <div className="flex min-w-0 items-center gap-2.5">
              <AudioCover track={current} className="hidden size-9 shrink-0 rounded-lg sm:block" />
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-foreground">{current.title}</p>
                <p className="truncate text-[11px] text-muted-foreground">{current.artist}</p>
              </div>
            </div>

            {/* Playback controls */}
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Previous track"
                title="Previous track (J)"
                onClick={previous}
              >
                <SkipBack className="size-4" />
              </Button>
              <Button
                size="icon"
                className="rounded-full"
                aria-label={isPlaying ? "Pause" : "Play"}
                title={isPlaying ? "Pause (Space / K)" : "Play (Space / K)"}
                onClick={toggle}
              >
                {isPlaying ? <Pause className="size-4" /> : <Play className="size-4" />}
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Next track"
                title="Next track (L)"
                onClick={next}
              >
                <SkipForward className="size-4" />
              </Button>
            </div>

            {/* Theme picker + fullscreen */}
            <div className="flex items-center justify-end gap-1">
              <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label="Choose animated lyrics theme"
                      className="max-w-44 gap-1.5"
                    >
                      <span className="truncate">{themeMeta.label}</span>
                      <ChevronsUpDown className="size-3.5 text-muted-foreground" />
                    </Button>
                  }
                />
                <DropdownMenuContent side="top" align="end" className="w-56">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel className="flex items-center justify-between">
                      <span>Theme</span>
                      <DropdownMenuShortcut>[ ]</DropdownMenuShortcut>
                    </DropdownMenuLabel>
                    <DropdownMenuRadioGroup
                      value={theme}
                      onValueChange={(value) => {
                        if (isThemeId(value)) setTheme(value)
                      }}
                    >
                      {ANIMATED_THEMES.map((item) => (
                        <DropdownMenuRadioItem key={item.id} value={item.id}>
                          {item.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuGroup>
                  {state.status === "ready" && state.lyrics ? (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => setPickerOpen(true)}>
                        Wrong lyrics?
                      </DropdownMenuItem>
                    </>
                  ) : null}
                  {syncedLines ? (
                    <DropdownMenuItem
                      onClick={() => {
                        // the export renders its own audio; the player would only talk over it
                        if (isPlaying) toggle()
                        // the player has no duration until the audio loads (e.g. right after a reload)
                        const length = duration || current.duration || syncedLines[syncedLines.length - 1].time + 5
                        setExportJob({ track: current, lines: syncedLines, position, duration: length, theme })
                      }}
                    >
                      Export video… (beta)
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuSeparator />
                  <div className="space-y-1 px-1.5 py-1 text-[11px] text-muted-foreground">
                    <p className="font-medium text-foreground/80">Shortcuts</p>
                    {SHORTCUTS.map((item) => (
                      <div key={item.keys} className="flex items-center justify-between gap-3">
                        <span>{item.label}</span>
                        <kbd className="rounded bg-muted px-1 py-0.5 font-mono text-[10px] text-foreground/80">
                          {item.keys}
                        </kbd>
                      </div>
                    ))}
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                title={isFullscreen ? "Exit fullscreen (F)" : "Fullscreen (F)"}
                onClick={toggleFullscreen}
              >
                {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
              </Button>
            </div>
          </div>
        </div>
      </div>
      <ExportVideoDialog job={exportJob} onClose={() => setExportJob(null)} />
      <LyricsPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        track={current}
        currentRecordId={state.status === "ready" ? state.recordId : null}
      />
    </div>
  )
}
