import {
  Component,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react"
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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { notify } from "@/components/ui/notification-toast"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SeekSlider } from "@/components/player/SeekSlider"
import { AudioCover } from "@/components/shared"
import { usePlayer } from "@/components/player/PlayerProvider"
import { LyricsEditorDialog } from "@/components/player/LyricsEditorDialog"
import { LyricsPickerDialog } from "@/components/player/LyricsPickerDialog"
import { AnimatedLyricsStage } from "@/components/player/animated-lyrics/themes"
import {
  ANIMATED_THEMES,
  lineProgressAt,
  splitLyricSections,
  type AnimatedThemeId,
} from "@/lib/animated-lyrics"
import { formatDuration, type Track } from "@/lib/library"
import { activeLineIndex, type LyricLine, type LyricsState } from "@/lib/lyrics"
import { useSmoothPosition } from "@/lib/use-smooth-position"
import { isThemeId } from "@/hooks/use-animated-theme"
import { useIdle } from "@/hooks/use-idle"
import { useLighterStage } from "@/hooks/use-lighter-stage"
import { toggleFullscreen, useIsFullscreen } from "@/hooks/use-fullscreen"
import { hasOpenOverlay, targetOwnsKey } from "@/lib/shortcuts"

const DOCK_IDLE_MS = 3000
const timeLabel = (seconds: number) => (seconds > 0 ? formatDuration(seconds) : "0:00")

/**
 * Owns the 60fps smoothed clock so only the stage re-renders every frame; themes that only
 * change on line boundaries skip the 60fps loop completely.
 */
function LiveStage({
  theme,
  continuous,
  isHeavy,
  onTooSlow,
  lines,
  position,
  duration,
  isPlaying,
  track,
}: {
  theme: AnimatedThemeId
  continuous: boolean
  /** Worth watching whether the device can keep up. */
  isHeavy: boolean
  /** It cannot, and drawing less did not help. */
  onTooSlow: () => void
  lines: LyricLine[]
  position: number
  duration: number
  isPlaying: boolean
  track: Track
}) {
  const smoothPosition = useSmoothPosition(position, isPlaying && continuous)
  const isLighter = useLighterStage(isHeavy && isPlaying, onTooSlow)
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
      duration={duration}
      isPlaying={isPlaying}
      isLighter={isHeavy && isLighter}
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

/** Without this, a theme that a device cannot draw would take the whole app down to a blank page. */
class StageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <StageMessage>
        <p>This theme does not work on this device.</p>
        <p className="text-xs">Pick another one from the menu below.</p>
      </StageMessage>
    )
  }
}

export function AnimatedLyricsView({
  state,
  retry,
  theme,
  setTheme,
}: {
  state: LyricsState
  retry: () => void
  theme: AnimatedThemeId
  setTheme: Dispatch<SetStateAction<AnimatedThemeId>>
}) {
  const { current, isPlaying, position, duration, toggle, next, previous, seek } = usePlayer()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrub, setScrub] = useState<number | null>(null)
  const [dockHovered, setDockHovered] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const isFullscreen = useIsFullscreen()
  // The dock tucks away whenever idle inside this stage (even while paused, for clean
  // screenshots); never while hovered, scrubbing, or under an open menu/dialog.
  const dockHidden = useIdle(
    !pickerOpen && !menuOpen && scrub === null && !dockHovered,
    DOCK_IDLE_MS,
    stageRef
  )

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
      if (hasOpenOverlay()) return
      // Playback keys are global (GlobalShortcuts); these only make sense on this stage.
      if (targetOwnsKey(event, event.target as Element | null)) return

      if (event.key === "[" || event.key === "]") {
        const step = event.key === "[" ? -1 : 1
        event.preventDefault()
        setTheme((prev) => {
          const index = ANIMATED_THEMES.findIndex((item) => item.id === prev)
          const nextIndex = (index + step + ANIMATED_THEMES.length) % ANIMATED_THEMES.length
          return ANIMATED_THEMES[nextIndex].id
        })
      } else if (event.key.toLowerCase() === "f" && !event.repeat) {
        event.preventDefault()
        toggleFullscreen()
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [setTheme])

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
          Animated Lyrics needs timestamped lyrics. Search LRCLIB for a synced version, or add the
          times yourself while the song plays.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setPickerOpen(true)}>
            Search synced lyrics
          </Button>
          <Button variant="outline" size="sm" onClick={() => setEditorOpen(true)}>
            Add times
          </Button>
        </div>
      </StageMessage>
    )
  } else {
    stage = (
      <StageBoundary key={theme}>
        <LiveStage
          theme={theme}
          continuous={themeMeta.continuous}
          isHeavy={themeMeta.isExperimental ?? false}
          onTooSlow={() =>
            notify.info("This theme is slow on your device", undefined, {
              children: "Change theme",
              onClick: () => setMenuOpen(true),
            })
          }
          lines={state.lyrics.lines}
          position={scrub ?? position}
          // the player has no duration until the audio loads (e.g. right after a reload)
          duration={duration || current.duration}
          isPlaying={isPlaying && scrub === null}
          track={current}
        />
      </StageBoundary>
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
                <DropdownMenuContent side="top" align="end" className="w-64">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>Theme</DropdownMenuLabel>
                    <DropdownMenuRadioGroup
                      value={theme}
                      onValueChange={(value) => {
                        if (isThemeId(value)) setTheme(value)
                      }}
                    >
                      {ANIMATED_THEMES.map((item) => (
                        <DropdownMenuRadioItem key={item.id} value={item.id}>
                          {item.label}
                          {item.isExperimental ? (
                            // the colours are forced: the menu recolours all of an item that is hovered
                            <Badge
                              title="Heavier than the other themes, so it may be slow on some devices"
                              className="ml-auto h-4.5 bg-amber-700 px-1.5 text-[11px] text-amber-50! dark:bg-amber-400 dark:text-amber-950!"
                            >
                              Experimental
                            </Badge>
                          ) : null}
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
      <LyricsEditorDialog open={editorOpen} onOpenChange={setEditorOpen} track={current} />
      <LyricsPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        track={current}
        currentRecordId={state.status === "ready" ? state.recordId : null}
      />
    </div>
  )
}
