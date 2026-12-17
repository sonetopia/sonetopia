import type { ReactNode } from "react"
import { useNavigate } from "react-router-dom"
import { cn } from "cn"
import { CoverPlayButton, EmptyState } from "@/components/shared"
import { TrackActions } from "@/components/track/TrackActions"
import { MetaValue } from "@/components/track/TrackList"
import { usePlayer } from "@/components/player/PlayerProvider"
import { useLibrary, type Track } from "@/lib/library"
import { withLibraryTail } from "@/lib/playback"

type QuickPicksListProps = {
  tracks: Track[]
  emptyAction?: ReactNode
  emptyTitle?: string
  emptyDescription?: string
}

/** Compact pick tiles: playable cover and title, an artist that opens a library search, and the track menu. */
export function QuickPicksList({
  tracks,
  emptyAction,
  emptyTitle = "Your library is empty",
  emptyDescription = "Upload your first audio file to get started.",
}: QuickPicksListProps) {
  const { current, isPlaying, toggle, playTracks } = usePlayer()
  const { tracks: library } = useLibrary()
  const navigate = useNavigate()

  if (tracks.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    )
  }

  return (
    <div className="grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-3">
      {tracks.map((track, index) => {
        const active = current?.id === track.id
        const play = () => (active ? toggle() : playTracks(withLibraryTail(tracks, library), index))
        return (
          <div
            key={track.id}
            className={cn(
              "flex min-w-0 items-center gap-2 rounded-lg p-1.5 pr-1",
              active && "border-primary/40 bg-accent/60"
            )}
          >
            <CoverPlayButton
              track={track}
              playing={active && isPlaying}
              onToggle={play}
            />
            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={play}
                title={active && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                className={cn(
                  "block w-full min-w-0 cursor-pointer truncate text-left text-sm font-medium hover:underline focus-visible:underline",
                  active && "text-primary"
                )}
              >
                {track.title}
              </button>
              <p className="flex min-w-0 text-xs text-muted-foreground">
                {track.artist ? (
                  <MetaValue
                    value={track.artist}
                    onSearch={(value) => navigate(`/library?q=${encodeURIComponent(value)}`)}
                  />
                ) : (
                  <span className="min-w-0 truncate">Unknown artist</span>
                )}
              </p>
            </div>
            <TrackActions track={track} />
          </div>
        )
      })}
    </div>
  )
}
