import { lazy, Suspense, useState } from "react"
import { Clapperboard, Image, RotateCw, Search, Share } from "lucide-react"
import type { ExportJob } from "@/components/player/ExportVideoDialog"
import { LyricsPickerDialog } from "@/components/player/LyricsPickerDialog"
import { usePlayer } from "@/components/player/PlayerProvider"
import { ShareLyricsDialog, type ShareLyricsJob } from "@/components/player/ShareLyricsDialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ANIMATED_THEMES, type AnimatedThemeId } from "@/lib/animated-lyrics"
import { useAuth } from "@/lib/auth"
import { canExportVideo } from "@/lib/features"
import { MAX_CARD_LINES } from "@/lib/lyric-card"
import { activeLineIndex, type LyricsState } from "@/lib/lyrics"
import { t, useLang } from "@/lib/i18n"

const ExportVideoDialog = lazy(() =>
  import("@/components/player/ExportVideoDialog").then((m) => ({ default: m.ExportVideoDialog }))
)

/** Why something in the menu cannot be picked; null when everything can. */
function menuNote(state: LyricsState, withVideo: boolean) {
  if (state.status === "error") return t("Could not load lyrics")
  if (state.status !== "ready") return t("Looking for lyrics…")
  if (!state.lyrics) return t("No lyrics for this song")
  if (state.lyrics.kind === "instrumental") return t("This track is instrumental")
  if (state.lyrics.kind === "plain" && withVideo) return t("A video needs synced lyrics")
  return null
}

function ShareKind({ name, about }: { name: string; about: string }) {
  return (
    <span className="min-w-0 pl-1">
      <span className="block">{name}</span>
      <span className="block truncate text-xs opacity-70">{about}</span>
    </span>
  )
}

/**
 * Shares the current song as a picture of its lyrics or, for whoever may export, as a video. The
 * menu is the same everywhere, so both kinds are always in sight. A song with nothing to share
 * keeps the button, and the menu says why, instead of the button coming and going between songs.
 */
export function ShareButton({
  lyricsState,
  theme,
  onRetry,
  onMenuOpen,
  iconOnly = false,
}: {
  lyricsState: LyricsState
  /** The animated theme a video is made in. */
  theme: AnimatedThemeId
  onRetry: () => void
  /** Lyrics may not be loaded yet where they are not on screen; the menu needs them. */
  onMenuOpen: () => void
  /** For the player bar, where every other control is an icon too. */
  iconOnly?: boolean
}) {
  useLang()
  const { current, isPlaying, position, duration, toggle } = usePlayer()
  const { user } = useAuth()
  const withVideo = canExportVideo(user)
  const [menuUsed, setMenuUsed] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [imageJob, setImageJob] = useState<ShareLyricsJob | null>(null)
  const [videoJob, setVideoJob] = useState<ExportJob | null>(null)

  if (!current) return null

  const lyrics = lyricsState.status === "ready" ? lyricsState.lyrics : null
  const words = lyrics && lyrics.kind !== "instrumental" ? lyrics : null
  const lines = lyrics?.kind === "synced" ? lyrics.lines : null
  const note = menuNote(lyricsState, withVideo)

  function shareImage() {
    if (!current || !words) return
    setImageJob({
      track: current,
      lyrics: words,
      playing: lines ? activeLineIndex(lines, position) : -1,
    })
  }

  function shareVideo() {
    if (!current || !lines) return
    // the export renders its own audio; the player would only talk over it
    if (isPlaying) toggle()
    // the player has no duration until the audio loads (e.g. right after a reload)
    const length = duration || current.duration || lines[lines.length - 1].time + 5
    setVideoJob({ track: current, lines, position, duration: length, theme })
  }

  return (
    <>
      <DropdownMenu
        onOpenChange={(open) => {
          if (!open) return
          setMenuUsed(true)
          onMenuOpen()
        }}
      >
        <DropdownMenuTrigger
          render={
            iconOnly ? (
              <Button variant="ghost" size="icon-lg" aria-label={t("Share")}>
                <Share className="size-5" />
              </Button>
            ) : (
              <Button variant="ghost" size="sm">
                <Share className="size-4" />
                {t("Share")}
              </Button>
            )
          }
        />
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuGroup>
            {note ? <DropdownMenuLabel>{note}</DropdownMenuLabel> : null}
            <DropdownMenuItem disabled={!words} onClick={shareImage}>
              <Image />
              <ShareKind
                name="Lyrics image"
                about={t("Up to {count} lines with the cover", { count: MAX_CARD_LINES })}
              />
            </DropdownMenuItem>
            {withVideo ? (
              <DropdownMenuItem disabled={!lines} onClick={shareVideo}>
                <Clapperboard />
                <ShareKind
                  name="Lyrics video"
                  about={t("Theme: {theme}", { theme: ANIMATED_THEMES.find((item) => item.id === theme)?.label ?? "" })}
                />
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuGroup>
          {lyricsState.status === "error" ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem closeOnClick={false} onClick={onRetry}>
                <RotateCw />
                {t("Try again")}
              </DropdownMenuItem>
            </>
          ) : lyricsState.status === "ready" && note ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setPickerOpen(true)}>
                <Search />
                {words ? t("Search synced lyrics") : t("Search lyrics")}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <ShareLyricsDialog job={imageJob} onClose={() => setImageJob(null)} />
      {/* a big download, so it waits for the menu to be opened */}
      {menuUsed && withVideo ? (
        <Suspense fallback={null}>
          <ExportVideoDialog job={videoJob} onClose={() => setVideoJob(null)} />
        </Suspense>
      ) : null}
      <LyricsPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        track={current}
        currentRecordId={lyricsState.status === "ready" ? lyricsState.recordId : null}
      />
    </>
  )
}
