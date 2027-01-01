import { Trash2Icon } from "lucide-react"
import { ConfirmDialog } from "@/components/ui/confirmation-dialog"
import { useLibrary, type Playlist } from "@/lib/library"
import { t, useLang } from "@/lib/i18n"

type PlaylistDeleteDialogProps = {
  /** Null while the dialog is closed, so the parent can keep it mounted. */
  playlist: Playlist | null
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Called after the playlist was deleted on the server. */
  onDeleted?: () => void
}

export function PlaylistDeleteDialog({
  playlist,
  open,
  onOpenChange,
  onDeleted,
}: PlaylistDeleteDialogProps) {
  useLang()
  const { deletePlaylist } = useLibrary()

  return (
    <ConfirmDialog
      open={open}
      variant="destructive"
      onOpenChange={onOpenChange}
      icon={<Trash2Icon />}
      title={t("Delete playlist")}
      description={t("Are you sure you want to delete \"{name}\"? The audio files stay in your library.", {
        name: playlist?.name ?? t("this playlist"),
      })}
      confirmLabel={t("Delete")}
      pendingLabel={t("Deleting...")}
      onConfirm={async () => {
        if (!playlist) return
        await deletePlaylist(playlist.id)
        onDeleted?.()
      }}
    />
  )
}