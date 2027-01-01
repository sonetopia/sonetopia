import { useEffect, useRef, useState, type FormEvent } from "react"
import { cn } from "cn"
import { Check, FileText, LoaderCircle, PencilLine, Search, Trash2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { notify } from "@/components/ui/notification-toast"
import { LyricsEditorDialog } from "@/components/player/LyricsEditorDialog"
import { LyricsFileHelp } from "@/components/player/LyricsFileHelp"
import { LYRICS_ACCEPT, lyricsFileError } from "@/lib/storage"
import { SEARCH_DEBOUNCE_MS, isSearchable } from "@/lib/search-input"
import { formatDuration, useLibrary, type Track } from "@/lib/library"
import {
  LyricsRateLimitedError,
  lookupTerms,
  rememberLyricsRecord,
  searchLyrics,
  toLyrics,
  type LrclibRecord,
} from "@/lib/lyrics"
import { t, useLang } from "@/lib/i18n"

/** Within this many seconds a record most likely is the same recording. */
const CLOSE_DURATION_S = 3
const PREVIEW_LINES = 4

type SearchState =
  | { status: "loading" }
  | { status: "ready"; records: LrclibRecord[] }
  | { status: "error"; message: string }

function initialQuery(track: Track) {
  const { title, artist } = lookupTerms(track)
  return [artist, title].filter(Boolean).join(" ")
}

function previewLines(record: LrclibRecord): string[] {
  const lyrics = toLyrics(record)
  if (!lyrics || lyrics.kind === "instrumental") return []
  const lines =
    lyrics.kind === "synced" ? lyrics.lines.map((line) => line.text) : lyrics.text.split(/\r?\n/)
  return lines.filter((line) => line.trim()).slice(0, PREVIEW_LINES)
}

function durationDelta(record: LrclibRecord, track: Track) {
  if (!(track.duration > 0)) return null
  const delta = Math.round(record.duration - track.duration)
  return { label: delta === 0 ? t("Same length") : `${delta > 0 ? "+" : "−"}${t("{count}s", { count: Math.abs(delta) })}`, close: Math.abs(delta) <= CLOSE_DURATION_S }
}

type LyricsPickerDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  track: Track
  /** The LRCLIB record shown right now, if any. */
  currentRecordId: number | null
}

/** Lets the user replace wrong lyrics, mark a track as having none, or go back to automatic. */
export function LyricsPickerDialog({ open, onOpenChange, track, currentRecordId }: LyricsPickerDialogProps) {
  useLang()
  const [editorOpen, setEditorOpen] = useState(false)
  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Opens above the full player: dim and blur it so focus stays on this dialog. */}
      <DialogContent
        overlayClassName="bg-black/40! supports-backdrop-filter:backdrop-blur-md!"
        className="flex max-h-[85svh] flex-col sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>{t("Choose lyrics")}</DialogTitle>
          <DialogDescription className="truncate">
            {t("For “{title}”", { title: track.title })} · {formatDuration(track.duration)}
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <PickerBody
            key={track.id}
            track={track}
            currentRecordId={currentRecordId}
            onDone={() => onOpenChange(false)}
            onEdit={() => {
              onOpenChange(false)
              setEditorOpen(true)
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
    <LyricsEditorDialog open={editorOpen} onOpenChange={setEditorOpen} track={track} />
    </>
  )
}

function PickerBody({
  track,
  currentRecordId,
  onDone,
  onEdit,
}: {
  track: Track
  currentRecordId: number | null
  onDone: () => void
  onEdit: () => void
}) {
  useLang()
  const { setTrackLyrics, setTrackLyricsFile } = useLibrary()
  const fileRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState(() => initialQuery(track))
  const [submitted, setSubmitted] = useState(query)
  const [search, setSearch] = useState<{ query: string; state: SearchState } | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(currentRecordId)
  const [saving, setSaving] = useState(false)

  // Search while typing, but only after a pause: LRCLIB rate-limits by IP.
  useEffect(() => {
    const next = query.trim()
    if (!isSearchable(next)) return
    const timer = window.setTimeout(() => setSubmitted(next), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [query])

  // One request per settled query, never one per keystroke.
  useEffect(() => {
    let stale = false
    searchLyrics(submitted).then(
      (records) => {
        if (!stale) setSearch({ query: submitted, state: { status: "ready", records } })
      },
      (cause: unknown) => {
        const message =
          cause instanceof LyricsRateLimitedError
            ? t("LRCLIB is busy right now. Try again in a moment.")
            : t("Could not search lyrics. Check your connection and try again.")
        if (!stale) setSearch({ query: submitted, state: { status: "error", message } })
      }
    )
    return () => {
      stale = true
    }
  }, [submitted])

  const state: SearchState =
    search && search.query === submitted ? search.state : { status: "loading" }
  const records = state.status === "ready" ? state.records : []
  const selected = records.find((record) => record.id === selectedId) ?? null

  function handleSearch(event: FormEvent) {
    event.preventDefault()
    const next = query.trim()
    if (!next) return
    // re-submitting the same text retries it
    if (next === submitted) setSearch(null)
    setSubmitted(next)
  }

  async function save(input: { lrclibId: number | null; pinned: boolean }, message: string) {
    setSaving(true)
    try {
      await setTrackLyrics(track.id, input)
      notify.success(message)
      onDone()
    } catch (cause) {
      notify.error(cause instanceof Error ? cause.message : t("Could not save the lyrics choice"))
    } finally {
      setSaving(false)
    }
  }

  async function chooseFile(input: HTMLInputElement) {
    const file = input.files?.[0] ?? null
    input.value = ""
    if (!file) return
    const error = lyricsFileError(file)
    if (error) {
      notify.error(error)
      return
    }
    setSaving(true)
    try {
      await setTrackLyricsFile(track.id, file)
      notify.success(t("Lyrics file saved"))
      onDone()
    } catch (cause) {
      notify.error(cause instanceof Error ? cause.message : t("Could not save the lyrics file"))
    } finally {
      setSaving(false)
    }
  }

  async function removeFile() {
    setSaving(true)
    try {
      await setTrackLyricsFile(track.id, null)
      notify.success(t("Lyrics file removed"))
      onDone()
    } catch (cause) {
      notify.error(cause instanceof Error ? cause.message : t("Could not remove the lyrics file"))
    } finally {
      setSaving(false)
    }
  }

  function applySelected() {
    if (!selected) return
    rememberLyricsRecord(selected)
    void save({ lrclibId: selected.id, pinned: true }, t("Lyrics updated"))
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
      {/* Everything above the buttons scrolls together, so the help never pushes content out of the dialog. */}
      <div className="scrollbar-none -mx-1 flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto px-1">
      <div className="shrink-0 space-y-2 rounded-lg border p-3">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <p className="text-sm font-medium">{t("Your own lyrics")}</p>
            <p className="text-xs text-muted-foreground">
              {track.hasLyricsFile
                ? t("In use now. They replace anything found on LRCLIB.")
                : t("Write or correct them here, or upload a .lrc or .txt file.")}
            </p>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept={LYRICS_ACCEPT}
            className="hidden"
            onChange={(event) => void chooseFile(event.currentTarget)}
          />
          <div className="flex shrink-0 items-center gap-1">
            {track.hasLyricsFile ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t("Remove lyrics file")}
                disabled={saving}
                onClick={() => void removeFile()}
              >
                <Trash2 />
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => fileRef.current?.click()}
            >
              <FileText />
              {track.hasLyricsFile ? t("Replace") : t("Upload")}
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={saving} onClick={onEdit}>
              <PencilLine />
              {t("Edit")}
            </Button>
          </div>
        </div>
        <LyricsFileHelp />
      </div>

      <form className="flex shrink-0 gap-2" onSubmit={handleSearch}>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label={t("Search lyrics")}
            value={query}
            maxLength={200}
            className="pl-9"
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <Button type="submit" variant="outline" disabled={!query.trim() || (state.status === "loading" && query.trim() === submitted)}>
          {t("Search")}
        </Button>
      </form>

      <div className="min-h-32 shrink-0">
        {state.status === "loading" ? (
          <p className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" />
            {t("Searching LRCLIB…")}
          </p>
        ) : state.status === "error" ? (
          <p role="alert" className="py-8 text-center text-sm text-muted-foreground">
            {state.message}
          </p>
        ) : records.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {t("No lyrics found. Try other words, like just the song title.")}
          </p>
        ) : (
          <ul role="listbox" aria-label={t("Lyrics results")} className="flex flex-col gap-1">
            {records.map((record) => {
              const delta = durationDelta(record, track)
              const active = record.id === selectedId
              return (
                <li key={record.id} role="option" aria-selected={active}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(record.id)}
                    className={cn(
                      "flex w-full items-start gap-2 rounded-lg border border-transparent p-2 text-left transition-colors hover:bg-accent/60",
                      active && "border-primary/40 bg-accent/60"
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{record.trackName}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {[record.artistName, record.albumName].filter(Boolean).join(" · ")}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <Badge variant="secondary">
                          {record.instrumental ? t("Instrumental") : record.syncedLyrics ? t("Synced") : t("Plain")}
                        </Badge>
                        {delta ? (
                          <Badge
                            variant="outline"
                            className={cn(!delta.close && "border-amber-500/50 text-amber-700 dark:text-amber-400")}
                            title={t("Length compared with this track")}
                          >
                            {delta.label}
                          </Badge>
                        ) : null}
                        {record.id === currentRecordId ? (
                          <span className="text-[11px] text-muted-foreground">{t("Current")}</span>
                        ) : null}
                      </div>
                    </div>
                    {active ? <Check className="mt-0.5 size-4 shrink-0 text-primary" /> : null}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {selected && previewLines(selected).length > 0 ? (
        <div className="shrink-0 rounded-lg bg-muted/60 p-3 text-sm leading-relaxed text-muted-foreground">
          {previewLines(selected).map((line, index) => (
            <p key={index} className="truncate">
              {line}
            </p>
          ))}
        </div>
      ) : null}

      </div>

      <DialogFooter className="shrink-0 items-stretch sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row">
          {track.lyricsPinned ? (
            <Button
              type="button"
              variant="ghost"
              disabled={saving}
              onClick={() => void save({ lrclibId: null, pinned: false }, t("Lyrics set back to automatic"))}
            >
              {t("Reset to automatic")}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            disabled={saving}
            onClick={() => void save({ lrclibId: null, pinned: true }, t("Marked as having no lyrics"))}
          >
            {t("No lyrics")}
          </Button>
        </div>
        <Button
          type="button"
          disabled={!selected || saving || (selected.id === currentRecordId && track.lyricsPinned)}
          onClick={applySelected}
        >
          {saving ? t("Saving...") : t("Use these lyrics")}
        </Button>
      </DialogFooter>
    </div>
  )
}
