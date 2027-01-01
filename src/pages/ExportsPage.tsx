import { useCallback, useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { Clapperboard, Download, Share2, Trash2 } from "lucide-react"
import { cn } from "cn"
import { EmptyState, PageHeader } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirmation-dialog"
import { notify } from "@/components/ui/notification-toast"
import { ANIMATED_THEMES } from "@/lib/animated-lyrics"
import { formatDate } from "@/lib/dates"
import { artistName } from "@/lib/library"
import {
  deleteAllExports,
  deleteExport,
  listExports,
  type SavedExport,
} from "@/lib/video-export/store"
import { t, useLang } from "@/lib/i18n"

function megabytes(bytes: number) {
  return `${(bytes / 1_048_576).toFixed(1)} MB`
}

export function ExportsPage() {
  useLang()
  const [items, setItems] = useState<SavedExport[] | null>(null)
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null)
  const [confirmAll, setConfirmAll] = useState(false)

  useEffect(() => {
    let stale = false
    void listExports().then((list) => {
      if (!stale) setItems(list)
    })
    void navigator.storage
      ?.estimate?.()
      .then((estimate) => {
        if (!stale && estimate.usage !== undefined && estimate.quota) {
          setUsage({ used: estimate.usage, quota: estimate.quota })
        }
      })
      .catch(() => {})
    return () => {
      stale = true
    }
  }, [])

  const total = useMemo(() => (items ?? []).reduce((sum, item) => sum + item.blob.size, 0), [items])

  async function remove(item: SavedExport) {
    try {
      await deleteExport(item.id)
      setItems((current) => current?.filter((other) => other.id !== item.id) ?? null)
    } catch {
      notify.error(t("Could not delete that video"))
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("Exports")}
        description={t("Videos made from animated lyrics. They are kept in this browser only, so clearing site data removes them.")}
      >
        {items && items.length > 0 ? (
          <Button variant="outline" onClick={() => setConfirmAll(true)}>
            <Trash2 />
            {t("Delete all")}
          </Button>
        ) : null}
      </PageHeader>

      {items === null ? null : items.length === 0 ? (
        <EmptyState
          icon={Clapperboard}
          title={t("No exported videos yet")}
          description={t("Open a song with synced lyrics, switch to animated lyrics and choose Export video.")}
          action={
            <Button variant="outline" render={<Link to="/library" />}>
              {t("Browse audio")}
            </Button>
          }
        />
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((item) => (
              <ExportCard key={item.id} item={item} onDelete={() => void remove(item)} />
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            {items.length === 1 ? t("1 video") : t("{count} videos", { count: items.length })} · {megabytes(total)}
            {usage ? t(" · this site uses {used} of {quota} the browser allows", { used: megabytes(usage.used), quota: megabytes(usage.quota) }) : ""}
          </p>
        </>
      )}

      <ConfirmDialog
        open={confirmAll}
        onOpenChange={setConfirmAll}
        variant="destructive"
        title={t("Delete all exported videos?")}
        description={t("They only exist in this browser, so they cannot be brought back.")}
        confirmLabel={t("Delete all")}
        pendingLabel={t("Deleting...")}
        onConfirm={async () => {
          await deleteAllExports()
          setItems([])
        }}
      />
    </div>
  )
}

/** A link that lives only for the click, so no object URL has to be kept around. */
function download(item: SavedExport) {
  const url = URL.createObjectURL(item.blob)
  const link = document.createElement("a")
  link.href = url
  link.download = item.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function ExportCard({ item, onDelete }: { item: SavedExport; onDelete: () => void }) {
  useLang()
  const [file] = useState(() => new File([item.blob], item.name, { type: item.blob.type }))
  const canShare = Boolean(navigator.canShare?.({ files: [file] }))
  const theme = ANIMATED_THEMES.find((entry) => entry.id === item.theme)?.label ?? item.theme

  // the ref callback owns the object URL: made when the video mounts, revoked when it leaves
  const attach = useCallback(
    (video: HTMLVideoElement | null) => {
      if (!video) return
      const url = URL.createObjectURL(item.blob)
      video.src = url
      return () => URL.revokeObjectURL(url)
    },
    [item.blob]
  )

  return (
    <li className="flex flex-col gap-3 rounded-xl border bg-card p-3">
      <video
        ref={attach}
        controls
        playsInline
        preload="metadata"
        className={cn(
          "m-auto max-h-[60svh] w-full rounded-lg bg-black object-contain",
          item.ratio === "16:9" ? "aspect-video" : "aspect-9/16"
        )}
      />
      <div className="min-w-0 space-y-0.5">
        <p className="truncate text-sm font-medium">{item.title}</p>
        <p className="truncate text-xs text-muted-foreground">
          {artistName(item.artist)} · {theme} · {t("{count}s", { count: Math.round(item.seconds) })} ·{" "}
          {megabytes(item.blob.size)}
        </p>
        <p className="text-xs text-muted-foreground">
          {formatDate(item.createdAt)}
        </p>
      </div>
      <div className="flex gap-2">
        <Button className="flex-1" onClick={() => download(item)}>
          <Download />
          {t("Download")}
        </Button>
        {canShare ? (
          <Button
            variant="outline"
            size="icon"
            aria-label={t("Share")}
            onClick={() => void navigator.share({ files: [file] }).catch(() => {})}
          >
            <Share2 />
          </Button>
        ) : null}
        <Button variant="outline" size="icon" aria-label={t("Delete {title}", { title: item.title })} onClick={onDelete}>
          <Trash2 />
        </Button>
      </div>
    </li>
  )
}
