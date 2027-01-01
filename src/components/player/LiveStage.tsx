import { Component, type ReactNode } from "react"
import { AnimatedLyricsStage } from "@/components/player/animated-lyrics/themes"
import { useLighterStage } from "@/hooks/use-lighter-stage"
import { lineProgressAt, type AnimatedThemeId } from "@/lib/animated-lyrics"
import type { Track } from "@/lib/library"
import { activeLineIndex, type LyricLine } from "@/lib/lyrics"
import { useSmoothPosition } from "@/lib/use-smooth-position"
import { t } from "@/lib/i18n"

/**
 * Owns the 60fps smoothed clock so only the stage re-renders every frame; themes that only
 * change on line boundaries skip the 60fps loop completely.
 */
export function LiveStage({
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

export function StageMessage({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-sm text-muted-foreground">
      {children}
    </div>
  )
}

/** Without this, a theme that a device cannot draw would take the whole app down to a blank page. */
export class StageBoundary extends Component<
  { hint?: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <StageMessage>
        <p>{t("This theme does not work on this device.")}</p>
        {this.props.hint ? <p className="text-xs">{this.props.hint}</p> : null}
      </StageMessage>
    )
  }
}
