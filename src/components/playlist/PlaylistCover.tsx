import { ListMusic } from "lucide-react"
import { AudioCover } from "@/components/shared"
import { playlistCoverId, useCoverUrl } from "@/lib/covers"
import type { Playlist, Track } from "@/lib/library"

function Placeholder() {
  return (
    <span className="grid size-full place-items-center bg-muted text-muted-foreground">
      <ListMusic className="size-6" />
    </span>
  )
}

/** Fills its box edge to edge: the playlist's own cover, else its tracks' covers, else a placeholder. */
export function PlaylistCover({ playlist, tracks }: { playlist: Playlist; tracks: Track[] }) {
  const coverUrl = useCoverUrl({
    id: playlistCoverId(playlist.id),
    coverVersion: playlist.coverVersion,
  })

  if (playlist.coverVersion) {
    // The collage would only flash by while the cover loads.
    if (!coverUrl) return <Placeholder />
    return <img src={coverUrl} alt="" className="size-full object-cover" />
  }

  if (tracks.length === 0) return <Placeholder />

  if (tracks.length === 1) {
    return <AudioCover track={tracks[0]} className="size-full rounded-none" />
  }

  if (tracks.length === 2) {
    return (
      <span className="grid size-full grid-cols-2 grid-rows-1 gap-px bg-muted">
        {tracks.slice(0, 2).map((track) => (
          <AudioCover key={track.id} track={track} className="size-full rounded-none" />
        ))}
      </span>
    )
  }

  return (
    <span className="grid size-full grid-cols-2 grid-rows-2 gap-px bg-muted">
      {tracks.slice(0, 4).map((track) => (
        <AudioCover key={track.id} track={track} className="size-full rounded-none" />
      ))}
    </span>
  )
}
