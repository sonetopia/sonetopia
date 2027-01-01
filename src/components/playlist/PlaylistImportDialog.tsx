import { useMemo, useState } from "react"
import { Check, ListPlus, LoaderCircle } from "lucide-react"
import type { PlaylistPreview } from "@/api/playlist-imports"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { formatDuration } from "@/lib/library"
import { selectionTotals, songsThatFit } from "@/lib/playlist-selection"
import { formatBytes, type StorageUsage } from "@/lib/storage"
import { cn } from "cn"
import { t, useLang } from "@/lib/i18n"

const songCount = (count: number) => (count === 1 ? t("1 song") : t("{count} songs", { count }))

/** Picks which songs of a playlist to import, and shows whether they fit before anything is downloaded. */
export function PlaylistImportDialog({
  preview,
  usage,
  onClose,
  onImport,
}: {
  preview: PlaylistPreview
  /** Null when it could not be loaded; the server checks once more anyway. */
  usage: StorageUsage | null
  onClose: () => void
  onImport: (songs: PlaylistPreview["songs"]) => Promise<void>
}) {
  useLang()
  const { songs, maxSongs } = preview
  const room = usage && !usage.unlimited ? (usage.remainingBytes ?? 0) : null
  const limits = useMemo(() => ({ room, maxSongs }), [room, maxSongs])
  const fitting = useMemo(() => songsThatFit(songs, limits), [songs, limits])
  const [picked, setPicked] = useState<ReadonlySet<number>>(fitting)
  const [starting, setStarting] = useState(false)

  const totals = selectionTotals(songs, picked, limits)
  const isOver = totals.tooLarge || totals.tooMany

  function toggle(index: number) {
    setPicked((prev) => {
      const next = new Set(prev)
      if (!next.delete(index)) next.add(index)
      return next
    })
  }

  async function submit() {
    setStarting(true)
    await onImport(songs.filter((_, index) => picked.has(index))).finally(() => setStarting(false))
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !starting && onClose()}>
      <DialogContent className="flex max-h-[88svh] flex-col sm:max-w-lg">
        <DialogHeader className="shrink-0 pr-8">
          <DialogTitle className="truncate">{preview.title}</DialogTitle>
          <DialogDescription>
            {preview.truncated ? t("First {songs}", { songs: songCount(songs.length) }) : songCount(songs.length)}
            {preview.source === "SPOTIFY" ? ` · ${t("audio from YouTube")}` : ""}
          </DialogDescription>
        </DialogHeader>

        <label className="flex shrink-0 cursor-pointer items-center gap-3 border-b px-1 pb-3 text-xs text-muted-foreground">
          <Checkbox
            disabled={fitting.size === 0}
            checked={picked.size > 0 && picked.size >= fitting.size}
            onCheckedChange={(checked) => setPicked(checked ? fitting : new Set())}
          />
          <span className="flex-1">{fitting.size < songs.length ? t("Select what fits") : t("Select all")}</span>
          <span className="tabular-nums">{t("{count} selected", { count: picked.size })}</span>
        </label>

        <ul className="scrollbar-none -my-2 min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {songs.map((song, index) => (
            <li key={`${index}-${song.url ?? song.title}`}>
              <label className="flex cursor-pointer items-center gap-3 rounded-md px-1 py-2 hover:bg-accent/50">
                <Checkbox checked={picked.has(index)} onCheckedChange={() => toggle(index)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{song.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[song.author, song.duration ? formatDuration(song.duration) : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                {song.inLibrary ? (
                  <Badge variant="outline">
                    <Check />
                    {t("In library")}
                  </Badge>
                ) : (
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {formatBytes(song.estimatedBytes)}
                  </span>
                )}
              </label>
            </li>
          ))}
        </ul>

        <DialogFooter className="shrink-0 flex-col gap-3 sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1 space-y-1.5 text-xs" aria-live="polite">
            <p className={cn("tabular-nums", isOver ? "text-destructive" : "text-muted-foreground")}>
              {totals.tooMany
                ? t("Pick up to {count} new songs", { count: maxSongs })
                : room === null
                  ? t("About {size}", { size: formatBytes(totals.bytes) })
                  : totals.tooLarge
                    ? t("About {size} too much", { size: formatBytes(totals.bytes - room) })
                    : t("About {size} of {room} left", { size: formatBytes(totals.bytes), room: formatBytes(room) })}
            </p>
            {room === null ? null : (
              <div className="h-1 overflow-hidden rounded-full bg-border sm:max-w-48">
                <div
                  className={cn("h-full rounded-full", totals.tooLarge ? "bg-destructive" : "bg-primary")}
                  style={{ width: `${Math.min(100, (totals.bytes / Math.max(room, 1)) * 100)}%` }}
                />
              </div>
            )}
          </div>
          <Button disabled={picked.size === 0 || isOver || starting} onClick={() => void submit()}>
            {starting ? <LoaderCircle className="animate-spin" /> : <ListPlus />}
            {t("Import")} {songCount(picked.size)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
