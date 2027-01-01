import { useState } from "react"
import { Download, Info, ListMusic, ListPlus, MoreHorizontal, Pencil, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { usePlayer } from "@/components/player/PlayerProvider"
import { useLibrary, type Track } from "@/lib/library"
import { EditAudioDialog } from "@/components/track/EditAudioDialog"
import { TrackDetailsDialog } from "@/components/track/TrackDetailsDialog"
import { TrackDeleteDialog } from "@/components/track/TrackDeleteDialog"
import { TrackDownloadDialog } from "@/components/track/TrackDownloadDialog"
import { t, useLang } from "@/lib/i18n"

export function TrackActions({ track }: { track: Track }) {
  useLang()
  const { playlists, addTrackToPlaylist } = useLibrary()
  const { enqueueNext, addToQueue } = usePlayer()
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [downloadOpen, setDownloadOpen] = useState(false)

  return (
    <>
      <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon-sm" aria-label={t("Actions for {title}", { title: track.title })} />}
      >
        <MoreHorizontal />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-40" align="end">
        <DropdownMenuItem onClick={() => enqueueNext(track)}>
          <ListPlus />
          {t("Play next")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => addToQueue(track)}>
          <ListMusic />
          {t("Add to queue")}
        </DropdownMenuItem>
        {playlists.length > 0 ? (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <ListMusic />
              {t("Add to playlist")}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              {playlists.map((playlist) => (
                <DropdownMenuItem
                  key={playlist.id}
                  disabled={playlist.trackIds.includes(track.id)}
                  onClick={() => void addTrackToPlaylist(playlist.id, track.id).catch(console.error)}
                >
                  {playlist.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ) : null}
        <DropdownMenuItem onClick={() => setDetailsOpen(true)}>
          <Info />
          {t("Show details")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setDownloadOpen(true)}>
          <Download />
          {t("Download")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setEditOpen(true)}>
          <Pencil />
          {t("Edit")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
          <Trash2 />
          {t("Delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
      </DropdownMenu>
      <TrackDetailsDialog track={track} open={detailsOpen} onOpenChange={setDetailsOpen} />
      <TrackDeleteDialog track={track} open={deleteOpen} onOpenChange={setDeleteOpen} />
      <EditAudioDialog track={track} open={editOpen} onOpenChange={setEditOpen} />
      <TrackDownloadDialog track={track} open={downloadOpen} onOpenChange={setDownloadOpen} />
    </>
  )
}