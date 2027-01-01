import { ConfirmDialog } from "@/components/ui/confirmation-dialog"
import { useLibrary, type Track } from "@/lib/library"
import { usePlayer } from "@/components/player/PlayerProvider"
import { Trash2Icon } from "lucide-react"
import { t, useLang } from "@/lib/i18n"

type TrackDeleteDialogProps = {
  track: Track
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function TrackDeleteDialog({ track, open, onOpenChange }: TrackDeleteDialogProps) {
  useLang()
  const { removeTrack } = useLibrary()
  const { removeTrackFromQueue } = usePlayer()

  return (
    <ConfirmDialog
      open={open}
      variant="destructive"
      onOpenChange={onOpenChange}
      icon={<Trash2Icon />}
      title={t("Delete audio")}
      description={t("Are you sure you want to delete \"{title}\"? This action cannot be undone.", { title: track?.title })}
      confirmLabel={t("Delete")}
      onConfirm={async () => {
        await removeTrack(track.id)
        removeTrackFromQueue(track.id)
      }}
      pendingLabel={t("Deleting...")}
    />
  )
}