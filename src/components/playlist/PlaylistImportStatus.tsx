import { useState } from "react"
import { LoaderCircle, Pause, RotateCw, TriangleAlert, X } from "lucide-react"
import type { PlaylistImport } from "@/api/playlist-imports"
import { Button } from "@/components/ui/button"
import { importFailureText } from "@/lib/i18n/server-errors"
import { ConfirmDialog } from "@/components/ui/confirmation-dialog"
import { notify } from "@/components/ui/notification-toast"
import { usePlaylistImports } from "@/lib/playlist-imports"
import { t, useLang } from "@/lib/i18n"

const report = (cause: unknown) =>
  notify.error(cause instanceof Error ? cause.message : t("Something went wrong"))

/** How far an import is, or which songs it could not add. */
export function PlaylistImportStatus({ item }: { item: PlaylistImport }) {
  useLang()
  const { retry, remove } = usePlaylistImports()
  const [confirming, setConfirming] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const failed = item.failures.length

  if (item.finished) {
    if (failed === 0) return null
    return (
      <section className="rounded-xl border bg-card p-3 text-sm">
        <div className="flex items-center gap-3">
          <TriangleAlert className="size-4 shrink-0 text-destructive" />
          <p className="min-w-0 flex-1 font-medium">
            {failed === 1 ? t("1 song failed") : t("{count} songs failed", { count: failed })}
          </p>
          <Button
            variant="outline"
            size="sm"
            disabled={retrying}
            onClick={() => {
              setRetrying(true)
              void retry(item.id)
                .catch(report)
                .finally(() => setRetrying(false))
            }}
          >
            <RotateCw />
            {t("Try again")}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("Dismiss")}
            onClick={() => void remove(item.id).catch(report)}
          >
            <X />
          </Button>
        </div>
        <ul className="scrollbar-none mt-2 max-h-48 space-y-1.5 overflow-y-auto overscroll-contain pl-7 text-xs">
          {item.failures.map((failure, index) => (
            <li key={index} className="flex gap-3">
              <span className="min-w-0 flex-1 truncate">
                {failure.author ? `${failure.title} · ${failure.author}` : failure.title}
              </span>
              <span className="shrink-0 text-muted-foreground">{importFailureText(failure.error)}</span>
            </li>
          ))}
        </ul>
      </section>
    )
  }

  const settled = item.done + failed
  return (
    <section className="space-y-2.5 rounded-xl border bg-card p-3 text-sm">
      <div className="flex items-center gap-3">
        {item.paused ? (
          <Pause className="size-4 shrink-0 text-muted-foreground" />
        ) : (
          <LoaderCircle className="size-4 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none" />
        )}
        <p className="min-w-0 flex-1 truncate font-medium tabular-nums" aria-live="polite">
          {item.paused ? t("Paused, resumes by itself") : t("Importing {done} of {total}", { done: settled, total: item.total })}
        </p>
        <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
          {t("Stop")}
        </Button>
      </div>
      <div
        role="progressbar"
        aria-label={t("Playlist import")}
        aria-valuemin={0}
        aria-valuemax={item.total}
        aria-valuenow={settled}
        className="h-1 overflow-hidden rounded-full bg-border"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-500"
          style={{ width: `${(settled / Math.max(item.total, 1)) * 100}%` }}
        />
      </div>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("Stop importing?")}
        confirmLabel={t("Stop")}
        cancelLabel={t("Keep importing")}
        onConfirm={() => remove(item.id)}
      />
    </section>
  )
}
