import { useState, type ReactNode } from "react"
import { Link } from "react-router-dom"
import { cn } from "cn"
import { ListMusic, MoreHorizontal, Play, Shuffle, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { PlaylistCover } from "@/components/playlist/PlaylistCover"
import { PlaylistDeleteDialog } from "@/components/playlist/PlaylistDeleteDialog"
import { EmptyState } from "@/components/shared"
import { usePlayer } from "@/components/player/PlayerProvider"
import { formatTotalDuration, useLibrary, type Playlist } from "@/lib/library"
import { t, useLang } from "@/lib/i18n"

type PlaylistListProps = {
  playlists: Playlist[]
  emptyAction?: ReactNode
  layout?: "grid" | "rail"
}

export function PlaylistList({ playlists, emptyAction, layout = "grid" }: PlaylistListProps) {
  useLang()
  const { tracksByIds } = useLibrary()
  const { playTracks, shuffle, toggleShuffle } = usePlayer()
  const [deleteTarget, setDeleteTarget] = useState<Playlist | null>(null)

  if (playlists.length === 0) {
    return (
      <EmptyState
        icon={ListMusic}
        title={t("No playlists yet")}
        description={t("Group audio by mood or activity.")}
        action={emptyAction}
      />
    )
  }

  return (
    <div
      className={cn(
        "py-1 scrollbar-none ps-[1px]",
        layout === "rail"
          ? "scrollbar-none flex gap-3 overflow-x-auto"
          : "grid gap-3 sm:grid-cols-4 2xl:grid-cols-6"
      )}
    >
      {playlists.map((playlist) => {
        const tracks = tracksByIds(playlist.trackIds)
        return (
          <Card
            key={playlist.id}
            className={cn("gap-0 p-0", layout === "rail" ? "w-60 shrink-0" : "w-full")}
          >
            <CardHeader className="relative block aspect-[3/2] p-0">
              <div className="absolute inset-0">
                <PlaylistCover playlist={playlist} tracks={tracks} />
              </div>
              <CardAction className="absolute top-2 right-2 z-10">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="secondary"
                        size="icon-sm"
                        className="bg-background/70 backdrop-blur-sm hover:bg-background"
                        aria-label={t("Actions for playlist {name}", { name: playlist.name })}
                      />
                    }
                  >
                    <MoreHorizontal />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-[150px]">
                    <DropdownMenuItem
                      disabled={tracks.length === 0}
                      onClick={() => playTracks(tracks, 0)}
                    >
                      <Play />
                      {t("Play")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={tracks.length === 0}
                      onClick={() => {
                        if (!shuffle) toggleShuffle()
                        playTracks(tracks, Math.floor(Math.random() * tracks.length), true)
                      }}
                    >
                      <Shuffle />
                      {t("Shuffle")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => setDeleteTarget(playlist)}
                    >
                      <Trash2 />
                      {t("Delete playlist")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </CardAction>
            </CardHeader>

            <CardFooter className="min-w-0 flex-col items-start gap-0.5">
              <CardTitle className="w-full min-w-0 truncate">
                <Link
                  to={`/playlists/${playlist.id}`}
                  title={playlist.name}
                  className="hover:underline"
                >
                  {playlist.name}
                </Link>
              </CardTitle>
              <CardDescription className="w-full min-w-0 truncate">
                {t("{count} audio", { count: tracks.length })} · {formatTotalDuration(tracks)}
              </CardDescription>
            </CardFooter>
          </Card>
        )
      })}

      <PlaylistDeleteDialog
        playlist={deleteTarget}
        open={deleteTarget !== null}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null)
        }}
      />
    </div>
  )
}
