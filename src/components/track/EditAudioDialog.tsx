import { useEffect, useRef, useState, type FormEvent } from "react"
import { FileText, ImagePlus, Trash2, Undo2 } from "lucide-react"
import { LyricsFileHelp } from "@/components/player/LyricsFileHelp"
import { getAudio, getAudioCover } from "@/api/audio"
import { getStorageUsage } from "@/api/auth"
import { Button } from "@/components/ui/button"
import { notify } from "@/components/ui/notification-toast"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  Field,
  FieldLabel,
  FieldGroup
} from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { kindOptions, useLibrary, type AudioKind, type Track } from "@/lib/library"
import {
  COVER_ACCEPT,
  LYRICS_ACCEPT,
  coverFileError,
  lyricsFileError,
  storageQuotaError,
} from "@/lib/storage"
import { t, useLang } from "@/lib/i18n"

const FORM_ID = "edit-audio-form"

type EditAudioDialogProps = {
  track: Track
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function EditAudioDialog({ track, open, onOpenChange }: EditAudioDialogProps) {
  useLang()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[calc(100svh-2rem)] flex-col sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("Edit audio")}</DialogTitle>
        </DialogHeader>
        <EditAudioForm key={track.id} track={track} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

/** Only there while the dialog is open, so it starts from the saved values every time. */
function EditAudioForm({ track, onClose }: { track: Track; onClose: () => void }) {
  useLang()
  const { updateTrack, removeTrackCover, setTrackLyricsFile } = useLibrary()
  const coverRef = useRef<HTMLInputElement>(null)
  const lyricsRef = useRef<HTMLInputElement>(null)

  const [title, setTitle] = useState(track.title)
  const [author, setAuthor] = useState("")
  const [album, setAlbum] = useState("")
  const [year, setYear] = useState("")
  const [kind, setKind] = useState<AudioKind>(track.kind)
  const [cover, setCover] = useState<File | null>(null)
  const [removeCover, setRemoveCover] = useState(false)
  const [lyrics, setLyrics] = useState<File | null>(null)
  const [removeLyrics, setRemoveLyrics] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false

    getAudio(track.id)
      .then((audio) => {
        if (cancelled) return
        setTitle(audio.title)
        setAuthor(audio.author ?? "")
        setAlbum(audio.album ?? "")
        setYear(audio.year != null ? String(audio.year) : "")
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          notify.error(cause instanceof Error ? cause.message : t("Could not load this audio"))
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [track.id])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (saving || title.trim().length === 0) return

    setSaving(true)
    try {
      if (cover || lyrics) {
        const [usage, previousCoverSize] = await Promise.all([
          getStorageUsage({ notifyUnauthorized: false }).catch(() => null),
          getAudioCover(track.id)
            .then((current) => current.fileSize ?? 0)
            .catch(() => 0),
        ])
        const quotaError = usage
          ? storageQuotaError(
              usage,
              Math.max(0, (cover?.size ?? 0) - previousCoverSize) +
                // a replaced lyrics file frees its old size; the server settles the exact difference
                (lyrics && !track.hasLyricsFile ? lyrics.size : 0)
            )
          : null
        // storageQuotaError already explains the situation in the support dialog
        if (quotaError) return
      }

      await updateTrack(track.id, {
        title: title.trim(),
        type: kind,
        author: author.trim() || undefined,
        album: album.trim() || undefined,
        year: year.trim() ? Number(year) : undefined,
        cover: cover ?? undefined,
      })
      if (removeCover && !cover && track.coverVersion) await removeTrackCover(track.id)
      if (lyrics) await setTrackLyricsFile(track.id, lyrics)
      else if (removeLyrics && track.hasLyricsFile) await setTrackLyricsFile(track.id, null)
      onClose()
    } catch (cause) {
      notify.error(cause instanceof Error ? cause.message : t("Could not save changes"))
    } finally {
      setSaving(false)
    }
  }

  function chooseCover(input: HTMLInputElement) {
    const file = input.files?.[0] ?? null
    input.value = ""
    if (!file) {
      setCover(null)
      return
    }

    const error = coverFileError(file)
    if (error) {
      notify.error(error)
      return
    }
    setCover(file)
    setRemoveCover(false)
  }

  function chooseLyrics(input: HTMLInputElement) {
    const file = input.files?.[0] ?? null
    input.value = ""
    if (!file) return

    const error = lyricsFileError(file)
    if (error) {
      notify.error(error)
      return
    }
    setLyrics(file)
    setRemoveLyrics(false)
  }

  const hasCover = Boolean(track.coverVersion)

  return (
    <>
      {/* Only the form scrolls, so the buttons stay in view when the lyrics help is open. */}
      <form
        id={FORM_ID}
        className="scrollbar-none -mx-1 flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto px-1"
        onSubmit={handleSubmit}
      >
        <Field>
          <FieldLabel htmlFor="edit-title">{t("Title")}</FieldLabel>
          <Input
            id="edit-title"
            value={title}
            required
            maxLength={200}
            disabled={loading}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>

        <FieldGroup>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="edit-author">{t("Artist / creator")}</FieldLabel>
              <Input
                id="edit-author"
                value={author}
                maxLength={80}
                disabled={loading}
                onChange={(event) => setAuthor(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="edit-album">{t("Album")}</FieldLabel>
              <Input
                id="edit-album"
                value={album}
                maxLength={120}
                disabled={loading}
                onChange={(event) => setAlbum(event.target.value)}
              />
            </Field>
          </div>
        </FieldGroup>

        <FieldGroup>
          <div className="grid gap-3 grid-cols-2">
            <Field>
              <FieldLabel htmlFor="edit-year">{t("Year")}</FieldLabel>
              <Input
                id="edit-year"
                type="number"
                inputMode="numeric"
                min={1000}
                max={9999}
                value={year}
                disabled={loading}
                onChange={(event) => setYear(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="edit-type">{t("Audio type")}</FieldLabel>
              <Select
                items={kindOptions()}
                value={kind}
                onValueChange={(value) => setKind(value as AudioKind)}
              >
                <SelectTrigger id="edit-type" className="w-full" disabled={loading}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {kindOptions().map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          </div>
        </FieldGroup>

        <Field>
          <FieldLabel htmlFor="edit-cover">{t("Cover image")}</FieldLabel>
          <input
            id="edit-cover"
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
              disabled={loading}
              onClick={() => coverRef.current?.click()}
            >
              <ImagePlus />
              {cover ? t("Change cover") : hasCover ? t("Replace cover") : t("Add cover")}
            </Button>
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={cover?.name}>
              {cover
                ? cover.name
                : removeCover
                  ? t("The cover will be removed")
                  : hasCover
                    ? t("Leave empty to keep the current cover")
                    : t("No cover")}
            </span>
            {cover ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t("Discard the chosen cover")}
                onClick={() => setCover(null)}
              >
                <Undo2 />
              </Button>
            ) : hasCover ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={removeCover ? t("Keep the current cover") : t("Remove the cover")}
                disabled={loading}
                onClick={() => setRemoveCover((value) => !value)}
              >
                {removeCover ? <Undo2 /> : <Trash2 />}
              </Button>
            ) : null}
          </div>
        </Field>

        <Field>
          <FieldLabel htmlFor="edit-lyrics">{t("Lyrics file")}</FieldLabel>
          <input
            id="edit-lyrics"
            ref={lyricsRef}
            type="file"
            accept={LYRICS_ACCEPT}
            className="hidden"
            onChange={(event) => chooseLyrics(event.currentTarget)}
          />
          <div className="flex min-w-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={() => lyricsRef.current?.click()}
            >
              <FileText />
              {lyrics ? t("Change lyrics") : track.hasLyricsFile ? t("Replace lyrics") : t("Add lyrics")}
            </Button>
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={lyrics?.name}>
              {lyrics
                ? lyrics.name
                : removeLyrics
                  ? t("The lyrics file will be removed")
                  : track.hasLyricsFile
                    ? t("Your own file is in use")
                    : t("Found automatically on LRCLIB")}
            </span>
            {lyrics ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t("Discard the chosen lyrics file")}
                onClick={() => setLyrics(null)}
              >
                <Undo2 />
              </Button>
            ) : track.hasLyricsFile ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={removeLyrics ? t("Keep the lyrics file") : t("Remove the lyrics file")}
                disabled={loading}
                onClick={() => setRemoveLyrics((value) => !value)}
              >
                {removeLyrics ? <Undo2 /> : <Trash2 />}
              </Button>
            ) : null}
          </div>
          <LyricsFileHelp className="mt-1" />
        </Field>

      </form>

      <DialogFooter>
        <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
          {t("Cancel")}
        </Button>
        <Button type="submit" form={FORM_ID} disabled={saving || loading || title.trim().length === 0}>
          {saving ? t("Saving...") : t("Save changes")}
        </Button>
      </DialogFooter>
    </>
  )
}
