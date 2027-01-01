import { useEffect, useRef } from "react"
import { LoaderCircle, Pause, Play, SkipBack, SkipForward } from "lucide-react"
import { useFloatingLyrics } from "@/components/player/FloatingLyrics"
import { LiveStage, StageBoundary, StageMessage } from "@/components/player/LiveStage"
import { usePlayer } from "@/components/player/PlayerProvider"
import { Button } from "@/components/ui/button"
import { useAnimatedTheme } from "@/hooks/use-animated-theme"
import { useCurrentLyrics } from "@/hooks/use-current-lyrics"
import { useSize } from "@/hooks/use-stage"
import { ANIMATED_THEMES } from "@/lib/animated-lyrics"
import { t, useLang } from "@/lib/i18n"

/** The themes are made for a page. In a window smaller than this they are shown smaller, not cut off. */
const ROOM = { width: 360, height: 440 }
const ignore = () => {}

/** What the floating window shows: the animated lyrics, with the controls while the mouse is on it. */
export function FloatingStage() {
  useLang()
  const { close } = useFloatingLyrics()
  const { current, isPlaying, position, duration, toggle, next, previous } = usePlayer()
  const { state } = useCurrentLyrics(true)
  const [theme] = useAnimatedTheme()
  const windowRef = useRef<HTMLDivElement>(null)
  const size = useSize(windowRef)

  // the queue was cleared: there is nothing to show any more
  useEffect(() => {
    if (!current) close()
  }, [current, close])
  if (!current) return null

  const meta = ANIMATED_THEMES.find((item) => item.id === theme) ?? ANIMATED_THEMES[0]
  const lines =
    state.status === "ready" && state.lyrics?.kind === "synced" ? state.lyrics.lines : null

  // the experimental ones are drawn to fit any size
  const zoom =
    size && !meta.isExperimental
      ? Math.min(1, size.width / ROOM.width, size.height / ROOM.height)
      : 1

  return (
    <div
      ref={windowRef}
      className="group fixed inset-0 flex flex-col overflow-hidden bg-background text-foreground"
    >
      {lines ? (
        <StageBoundary key={theme}>
          <div className="absolute inset-0 flex flex-col" style={{ zoom }}>
            <LiveStage
              theme={theme}
              continuous={meta.continuous}
              isHeavy={meta.isExperimental ?? false}
              // there is no room to say so here; the lighter picture is all that can be done
              onTooSlow={ignore}
              lines={lines}
              position={position}
              duration={duration || current.duration}
              isPlaying={isPlaying}
              track={current}
            />
          </div>
        </StageBoundary>
      ) : (
        <StageMessage>
          <div className="max-w-full">
            <p className="truncate font-medium text-foreground">{current.title}</p>
            <p className="truncate text-xs">{current.artist}</p>
          </div>
          {state.status === "loading" ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <p className="text-xs">{t("No synced lyrics")}</p>
          )}
        </StageMessage>
      )}
      <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1 bg-linear-to-t from-black/70 to-transparent pt-8 pb-2 text-white opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
        <Button
          variant="ghost"
          size="icon-sm"
          className="hover:bg-white/20 hover:text-white dark:hover:bg-white/20"
          aria-label={t("Previous track")}
          onClick={previous}
        >
          <SkipBack className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className="hover:bg-white/20 hover:text-white dark:hover:bg-white/20"
          aria-label={isPlaying ? t("Pause") : t("Play")}
          onClick={toggle}
        >
          {isPlaying ? <Pause className="size-4" /> : <Play className="size-4" />}
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className="hover:bg-white/20 hover:text-white dark:hover:bg-white/20"
          aria-label={t("Next track")}
          onClick={next}
        >
          <SkipForward className="size-4" />
        </Button>
      </div>
    </div>
  )
}
