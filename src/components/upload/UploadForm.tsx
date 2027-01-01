import { useRef, useState, type DragEvent, type FormEvent } from "react"
import { cn } from "cn"
import {
  ChevronDown,
  FileAudio,
  HardDriveUpload,
  ImagePlus,
  FileText,
  Trash2,
  Upload,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { notify } from "@/components/ui/notification-toast"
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
import { getStorageUsage } from "@/api/auth"
import { useAuth } from "@/lib/auth"
import {
  kindOptions,
  useLibrary,
  type AudioKind,
  type UploadInput,
} from "@/lib/library"
import {
  AUDIO_ACCEPT,
  COVER_ACCEPT,
  LYRICS_ACCEPT,
  audioFileError,
  coverFileError,
  lyricsFileError,
  storageQuotaError,
} from "@/lib/storage"
import { LyricsFileHelp } from "@/components/player/LyricsFileHelp"
import { useNavigate } from "react-router-dom"
import { t, useLang } from "@/lib/i18n"

type Draft = {
  id: string
  file: File
  title: string
  author: string
  album: string
  year: string
  kind: AudioKind
  cover: File | null
  lyrics: File | null
  open: boolean
}

const stripExtension = (name: string) => name.replace(/\.[^.]+$/, "")
const fileSizeMb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`

export function UploadForm() {
  useLang()
  const { addUploads } = useLibrary()
  const { user } = useAuth()
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [linkAllId, setLinkAllId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [dragActive, setDragActive] = useState(false)

  function addFiles(files: File[]) {
    const rejected: string[] = []
    const accepted: Draft[] = []

    for (const file of files) {
      const error = audioFileError(file)
      if (error) {
        rejected.push(error)
        continue
      }
      accepted.push({
        id: crypto.randomUUID(),
        file,
        title: stripExtension(file.name),
        author: "",
        album: "",
        year: "",
        kind: "music",
        cover: null,
        lyrics: null,
        open: true,
      })
    }

    if (rejected.length > 0) {
      notify.error(
        rejected.length === 1 ? rejected[0] : t("{count} files were skipped", { count: rejected.length }),
        rejected.length > 1 ? rejected.join("; ") : undefined
      )
    }
    if (accepted.length) setDrafts((prev) => [...prev, ...accepted])
  }

  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    dragDepth.current += 1
    setDragActive(true)
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy"
  }

  function handleDragLeave() {
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setDragActive(false)
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    dragDepth.current = 0
    setDragActive(false)
    addFiles(Array.from(event.dataTransfer.files))
  }

  function updateDraft(id: string, patch: Partial<Draft>) {
    setDrafts((prev) => prev.map((draft) => (draft.id === id ? { ...draft, ...patch } : draft)))
  }

  // Shared fields propagate to every draft while this card is the "copy to all" source.
  function applyField(id: string, patch: Partial<Draft>) {
    setDrafts((prev) =>
      prev.map((draft) =>
        draft.id === id || linkAllId === id ? { ...draft, ...patch } : draft
      )
    )
  }

  function toggleLinkAll(id: string) {
    if (linkAllId === id) {
      setLinkAllId(null)
      return
    }
    setLinkAllId(id)
    const source = drafts.find((draft) => draft.id === id)
    if (!source) return
    setDrafts((prev) =>
      prev.map((draft) =>
        draft.id === id
          ? draft
          : {
              ...draft,
              author: source.author,
              album: source.album,
              year: source.year,
              kind: source.kind,
              cover: source.cover,
            }
      )
    )
  }

  function removeDraft(id: string) {
    setDrafts((prev) => prev.filter((draft) => draft.id !== id))
    if (linkAllId === id) setLinkAllId(null)
  }

  function clearAll() {
    setDrafts([])
    setLinkAllId(null)
    if (inputRef.current) inputRef.current.value = ""
  }

  function chooseCover(id: string, input: HTMLInputElement) {
    const file = input.files?.[0] ?? null
    input.value = ""
    if (!file) {
      applyField(id, { cover: null })
      return
    }

    const error = coverFileError(file)
    if (error) {
      notify.error(error)
      return
    }
    applyField(id, { cover: file })
  }

  function chooseLyrics(id: string, input: HTMLInputElement) {
    const file = input.files?.[0] ?? null
    input.value = ""
    if (!file) return
    const error = lyricsFileError(file)
    if (error) {
      notify.error(error)
      return
    }
    // lyrics belong to one song, so they never follow the "copy to every file" link
    updateDraft(id, { lyrics: file })
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (drafts.length === 0 || saving) return

    const inputs: UploadInput[] = drafts.map((draft) => ({
      file: draft.file,
      title: draft.title.trim() || draft.file.name,
      artist: draft.author,
      kind: draft.kind,
      album: draft.album.trim() || undefined,
      year: draft.year.trim() ? Number(draft.year) : undefined,
      cover: draft.cover ?? undefined,
      lyrics: draft.lyrics ?? undefined,
    }))

    const neededBytes = drafts.reduce(
      (total, draft) =>
        total + draft.file.size + (draft.cover?.size ?? 0) + (draft.lyrics?.size ?? 0),
      0
    )

    setSaving(true)
    try {
      if (user) {
        const usage = await getStorageUsage({ notifyUnauthorized: false }).catch(() => null)
        const quotaError = usage ? storageQuotaError(usage, neededBytes) : null
        if (quotaError) {
          notify.error(quotaError)
          return
        }
      }

      const count = await addUploads(inputs)
      setDrafts([])
      setLinkAllId(null)
      notify.success(count === 1 ? t("1 file added to your library.") : t("{count} files added to your library.", { count }), undefined, {
        children: t("View"),
        onClick: () => {
          navigate("/library")
        },
      })
      if (inputRef.current) inputRef.current.value = ""
    } catch (cause) {
      notify.error(cause instanceof Error ? cause.message : t("Upload failed"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          "flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-8 text-center transition-all duration-200",
          dragActive
            ? "scale-[1.01] border-primary bg-primary/10 shadow-[0_0_45px_-20px_var(--color-primary)] ring-1 ring-primary/30"
            : "border-border bg-card/60"
        )}
      >
        <span
          className={cn(
            "grid size-11 place-items-center rounded-full transition-colors",
            dragActive ? "bg-primary text-primary-foreground" : "bg-accent text-accent-foreground"
          )}
        >
          <HardDriveUpload className={cn("size-5 transition-transform", dragActive && "scale-110")} />
        </span>
        <div className="space-y-1">
          <p className={cn("text-sm font-medium", dragActive && "text-primary")}>
            {dragActive ? t("Release to upload") : t("Select your audio to upload")}
          </p>
          <p className="text-xs text-muted-foreground mt-4 mb-1">
            {dragActive
              ? t("Drop the files to add them to the list below.")
              : t("Or drop your files here.")}
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={AUDIO_ACCEPT}
          multiple
          className="hidden"
          onChange={(event) => addFiles(Array.from(event.target.files ?? []))}
        />
        <Button type="button" variant="outline" onClick={() => inputRef.current?.click()}>
          <Upload />
          {t("Choose files")}
        </Button>
      </div>

      {drafts.length > 0 ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">
              {drafts.length === 1
                ? t("1 file ready to save")
                : t("{count} files ready to save", { count: drafts.length })}
            </p>
            <Button type="button" variant="ghost" size="sm" onClick={clearAll}>
              <X />
              {t("Clear all")}
            </Button>
          </div>

          <ul className="flex flex-col gap-3">
            {drafts.map((draft) => {
              const linked = linkAllId === draft.id
              return (
                <li key={draft.id} className="overflow-hidden rounded-xl border bg-card">
                  <div className="flex items-center gap-3 p-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                      <FileAudio className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{draft.title || draft.file.name}</p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {draft.file.name} - {fileSizeMb(draft.file.size)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-expanded={draft.open}
                      onClick={() => updateDraft(draft.id, { open: !draft.open })}
                    >
                      <ChevronDown
                        className={cn("transition-transform", draft.open && "rotate-180")}
                      />
                      {t("Details")}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("Remove {name}", { name: draft.file.name })}
                      onClick={() => removeDraft(draft.id)}
                    >
                      <Trash2 />
                    </Button>
                  </div>

                  {draft.open ? (
                    <div className="flex flex-col gap-3 border-t bg-muted/20 p-3">
                      {drafts.length > 1 ? (
                        <Field orientation="horizontal">
                          <Checkbox
                            id={`link-${draft.id}`}
                            checked={linked}
                            onCheckedChange={() => toggleLinkAll(draft.id)}
                          />
                          <FieldLabel htmlFor={`link-${draft.id}`} className="font-normal">
                            {t("Copy these details to every file")}
                          </FieldLabel>
                        </Field>
                      ) : null}

                      <Field>
                        <FieldLabel htmlFor={`title-${draft.id}`}>{t("Title")}</FieldLabel>
                        <Input
                          id={`title-${draft.id}`}
                          value={draft.title}
                          maxLength={200}
                          onChange={(event) => updateDraft(draft.id, { title: event.target.value })}
                        />
                      </Field>
                      <FieldGroup>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field>
                            <FieldLabel htmlFor={`author-${draft.id}`}>{t("Artist / creator")}</FieldLabel>
                            <Input
                              id={`author-${draft.id}`}
                              value={draft.author}
                              maxLength={80}
                              onChange={(event) => applyField(draft.id, { author: event.target.value })}
                            />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor={`album-${draft.id}`}>{t("Album")}</FieldLabel>
                            <Input
                              id={`album-${draft.id}`}
                              value={draft.album}
                              maxLength={120}
                              onChange={(event) => applyField(draft.id, { album: event.target.value })}
                            />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor={`year-${draft.id}`}>{t("Year")}</FieldLabel>
                            <Input
                              id={`year-${draft.id}`}
                              type="number"
                              inputMode="numeric"
                              min={1000}
                              max={9999}
                              value={draft.year}
                              onChange={(event) => applyField(draft.id, { year: event.target.value })}
                            />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor={`kind-${draft.id}`}>{t("Audio type")}</FieldLabel>
                            <Select
                              items={kindOptions()}
                              value={draft.kind}
                              onValueChange={(value) =>
                                applyField(draft.id, { kind: value as AudioKind })
                              }
                            >
                              <SelectTrigger id={`kind-${draft.id}`} className="w-full">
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
                      <Field className="sm:col-span-2">
                        <FieldLabel htmlFor={`cover-${draft.id}`}>{t("Cover image")}</FieldLabel>
                        <input
                          id={`cover-${draft.id}`}
                          type="file"
                          accept={COVER_ACCEPT}
                          className="hidden"
                          onChange={(event) => chooseCover(draft.id, event.currentTarget)}
                        />
                        <div className="flex min-w-0 items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                              document.getElementById(`cover-${draft.id}`)?.click()
                            }
                          >
                            <ImagePlus />
                            {draft.cover ? t("Change cover") : t("Choose cover")}
                          </Button>
                          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={draft.cover?.name}>
                            {draft.cover ? draft.cover.name : t("No cover")}
                          </span>
                        </div>
                      </Field>
                      <Field>
                        <FieldLabel htmlFor={`lyrics-${draft.id}`}>{t("Lyrics file (optional)")}</FieldLabel>
                        <input
                          id={`lyrics-${draft.id}`}
                          type="file"
                          accept={LYRICS_ACCEPT}
                          className="hidden"
                          onChange={(event) => chooseLyrics(draft.id, event.currentTarget)}
                        />
                        <div className="flex min-w-0 items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => document.getElementById(`lyrics-${draft.id}`)?.click()}
                          >
                            <FileText />
                            {draft.lyrics ? t("Change lyrics") : t("Choose .lrc / .txt")}
                          </Button>
                          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={draft.lyrics?.name}>
                            {draft.lyrics ? draft.lyrics.name : t("Found automatically on LRCLIB")}
                          </span>
                          {draft.lyrics ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={t("Remove lyrics file")}
                              onClick={() => updateDraft(draft.id, { lyrics: null })}
                            >
                              <X />
                            </Button>
                          ) : null}
                        </div>
                        <LyricsFileHelp className="mt-1" />
                      </Field>
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={drafts.length === 0 || saving}>
          <Upload />
          {saving
            ? t("Uploading...")
            : drafts.length > 0
              ? drafts.length === 1
                ? t("Save 1 file")
                : t("Save {count} files", { count: drafts.length })
              : t("Save to library")}
        </Button>
      </div>
      </form>
    </div>
  )
}
