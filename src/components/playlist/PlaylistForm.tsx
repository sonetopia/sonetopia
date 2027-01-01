import { useRef, useState, type FormEvent, type ReactElement } from "react"
import { ImagePlus, Trash2, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { notify } from "@/components/ui/notification-toast"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Field, FieldLabel } from "@/components/ui/field"
import { COVER_ACCEPT, coverFileError } from "@/lib/storage"
import { t, useLang } from "@/lib/i18n"

export type PlaylistFormValues = {
  name: string
  /** A new cover, or null to remove the current one. Left out when the cover stays as it is. */
  cover?: File | null
}

type PlaylistFormProps = {
  /** Opens the form. Without one, `open` and `onOpenChange` do. */
  trigger?: ReactElement
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Given when editing. */
  initial?: PlaylistFormValues
  /** The playlist has its own cover, so it can be replaced or removed. */
  hasCover?: boolean
  submitLabel?: string
  /** Awaited: the dialog only closes when saving succeeded. */
  onSubmit: (values: PlaylistFormValues) => void | Promise<void>
}

export function PlaylistForm({
  trigger,
  open: openFromOutside,
  onOpenChange,
  initial,
  hasCover,
  submitLabel,
  onSubmit,
}: PlaylistFormProps) {
  useLang()
  const [openByTrigger, setOpenByTrigger] = useState(false)
  const open = openFromOutside ?? openByTrigger
  const setOpen = onOpenChange ?? setOpenByTrigger
  const [saving, setSaving] = useState(false)

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && setOpen(next)}>
      {trigger ? <DialogTrigger render={trigger} /> : null}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{initial ? t("Edit playlist") : t("New playlist")}</DialogTitle>
        </DialogHeader>
        <PlaylistFields
          initial={initial}
          hasCover={hasCover}
          submitLabel={submitLabel}
          onSubmit={onSubmit}
          saving={saving}
          setSaving={setSaving}
          onClose={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  )
}

/** Only there while the dialog is open, so it starts from the saved values every time. */
function PlaylistFields({
  initial,
  hasCover = false,
  submitLabel = t("Save"),
  onSubmit,
  saving,
  setSaving,
  onClose,
}: Pick<PlaylistFormProps, "initial" | "hasCover" | "submitLabel" | "onSubmit"> & {
  saving: boolean
  setSaving: (saving: boolean) => void
  onClose: () => void
}) {
  useLang()
  const [values, setValues] = useState<PlaylistFormValues>(initial ?? { name: "" })
  const coverRef = useRef<HTMLInputElement>(null)
  const isValid = values.name.trim().length > 0

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!isValid || saving) return

    setSaving(true)
    try {
      await onSubmit({ ...values, name: values.name.trim() })
      onClose()
    } catch (cause) {
      notify.error(cause instanceof Error ? cause.message : t("Could not save the playlist"))
    } finally {
      setSaving(false)
    }
  }

  const { cover } = values
  const setCover = (next: File | null | undefined) =>
    setValues((prev) => ({ ...prev, cover: next }))

  function chooseCover(input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = ""
    if (!file) return

    const error = coverFileError(file)
    if (error) {
      notify.error(error)
      return
    }
    setCover(file)
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
      <Field>
        <FieldLabel htmlFor="playlist-name">{t("Name")}</FieldLabel>
        <Input
          id="playlist-name"
          value={values.name}
          maxLength={60}
          autoFocus
          disabled={saving}
          autoComplete="off"
          onChange={(event) => setValues((prev) => ({ ...prev, name: event.target.value }))}
        />
      </Field>

      <Field>
        <FieldLabel htmlFor="playlist-cover">{t("Cover image")}</FieldLabel>
        <input
          id="playlist-cover"
          ref={coverRef}
          type="file"
          accept={COVER_ACCEPT}
          className="hidden"
          onChange={(event) => chooseCover(event.currentTarget)}
        />
        <div className="flex min-w-0 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => coverRef.current?.click()}
          >
            <ImagePlus />
            {cover ? t("Change cover") : hasCover ? t("Replace cover") : t("Add cover")}
          </Button>
          <span
            className="min-w-0 flex-1 truncate text-xs text-muted-foreground"
            title={cover?.name}
          >
            {cover
              ? cover.name
              : cover === null
                ? t("The cover will be removed")
                : hasCover
                  ? t("Leave empty to keep the current cover")
                  : t("Made from the covers of its audio")}
          </span>
          {cover ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t("Discard the chosen cover")}
              disabled={saving}
              onClick={() => setCover(undefined)}
            >
              <Undo2 />
            </Button>
          ) : hasCover ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={cover === null ? t("Keep the current cover") : t("Remove the cover")}
              disabled={saving}
              onClick={() => setCover(cover === null ? undefined : null)}
            >
              {cover === null ? <Undo2 /> : <Trash2 />}
            </Button>
          ) : null}
        </div>
      </Field>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={saving}
          onClick={onClose}
        >
          {t("Cancel")}
        </Button>
        <Button type="submit" disabled={!isValid || saving}>
          {saving ? t("Saving...") : submitLabel}
        </Button>
      </DialogFooter>
    </form>
  )
}
