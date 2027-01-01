import { useEffect, useMemo, useRef, useState } from "react"
import { cn } from "cn"
import { Download, Share2 } from "lucide-react"
import { ExportLyricList } from "@/components/player/ExportLyricList"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { notify } from "@/components/ui/notification-toast"
import { useCoverUrl } from "@/lib/covers"
import { downloadBaseName, saveBlob } from "@/lib/download"
import { artistName, type Track } from "@/lib/library"
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  MAX_CARD_LINES,
  cardColors,
  cardLines,
  drawLyricCard,
  loadCardFonts,
  samplePixels,
  selectedTexts,
  startingSelection,
  tapCardLine,
} from "@/lib/lyric-card"
import type { Lyrics } from "@/lib/lyrics"
import { loadImage } from "@/lib/video-export/frame-kit"
import { t, useLang } from "@/lib/i18n"

/** What was playing when the dialog opened; it stays put even if the queue moves on. */
export type ShareLyricsJob = {
  track: Track
  lyrics: Lyrics
  /** Index of the line being sung, or -1. */
  playing: number
}

/** On a desktop both sides are this tall; 15rem is what the header and the footer take. */
const DESKTOP_HEIGHT = "md:h-[min(max(calc(92svh_-_15rem),15rem),500px)]"

export function ShareLyricsDialog({
  job,
  onClose,
}: {
  job: ShareLyricsJob | null
  onClose: () => void
}) {
  useLang()
  return (
    <Dialog open={job !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[92svh] max-h-[92svh] flex-col overflow-hidden md:h-auto md:max-w-3xl">
        <DialogHeader className="shrink-0">
          <DialogTitle>{t("Share lyrics")}</DialogTitle>
          <DialogDescription className="truncate">{job?.track.title}</DialogDescription>
        </DialogHeader>
        {job ? <ShareLyricsBody key={job.track.id} job={job} /> : null}
      </DialogContent>
    </Dialog>
  )
}

type Assets = Record<"cover" | "logo", HTMLImageElement | null>

function ShareLyricsBody({ job }: { job: ShareLyricsJob }) {
  useLang()
  const { track } = job
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const coverUrl = useCoverUrl(track)
  const [lines] = useState(() => cardLines(job.lyrics))
  const [initial] = useState(() => startingSelection(lines, job.playing))
  const [selection, setSelection] = useState(initial)
  const [assets, setAssets] = useState<Assets | null>(null)
  const [colorIndex, setColorIndex] = useState(0)
  const colors = useMemo(() => cardColors(samplePixels(assets?.cover ?? null)), [assets])
  const color = colors[colorIndex] ?? colors[0]
  const [canShare] = useState(() =>
    Boolean(navigator.canShare?.({ files: [new File([], "lyrics.png", { type: "image/png" })] }))
  )

  useEffect(() => {
    let stale = false
    void Promise.all([loadImage(coverUrl), loadImage("/favicon.svg"), loadCardFonts()]).then(
      ([cover, logo]) => {
        if (!stale) setAssets({ cover, logo })
      }
    )
    return () => {
      stale = true
    }
  }, [coverUrl])

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d")
    if (!ctx || !assets) return
    drawLyricCard(ctx, {
      title: track.title,
      artist: artistName(track.artist),
      texts: selectedTexts(lines, selection),
      color,
      ...assets,
    })
  }, [assets, color, lines, selection, track.artist, track.title])

  function withImage(use: (file: File) => void) {
    canvasRef.current?.toBlob((blob) => {
      if (!blob) {
        notify.error(t("Could not create the image. Try again."))
        return
      }
      use(new File([blob], `${downloadBaseName(track)} (lyrics).png`, { type: "image/png" }))
    }, "image/png")
  }

  function share(file: File) {
    navigator.share({ files: [file] }).catch((cause: unknown) => {
      // closing the share sheet is a choice, not a failure
      if (cause instanceof DOMException && cause.name === "AbortError") return
      notify.error(t("Could not open sharing. Download the image instead."))
    })
  }

  const ready = assets !== null && selection !== null

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-4 md:flex-none md:flex-row md:gap-6">
        <div className={cn("flex h-[36svh] shrink-0 justify-center", DESKTOP_HEIGHT)}>
          <canvas
            ref={canvasRef}
            width={CARD_WIDTH}
            height={CARD_HEIGHT}
            role="img"
            aria-label={t("Lyrics card preview")}
            className="aspect-4/5 h-full rounded-lg bg-muted"
          />
        </div>

        <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col gap-4", DESKTOP_HEIGHT)}>
          <div className="flex shrink-0 items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">{t("Background")}</span>
            <div className="flex gap-2">
              {assets
                ? colors.map((value, index) => (
                    <button
                      key={value}
                      type="button"
                      aria-label={t("Background colour {number}", { number: index + 1 })}
                      aria-pressed={value === color}
                      onClick={() => setColorIndex(index)}
                      style={{ backgroundColor: value }}
                      className={cn(
                        "size-7 cursor-pointer rounded-full border border-foreground/20 ring-offset-2 ring-offset-background outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        value === color && "ring-2 ring-foreground"
                      )}
                    />
                  ))
                : null}
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-2">
            {/* as tall as the Clear button, so the row does not jump when the button comes and goes */}
            <div className="flex h-6 shrink-0 items-center justify-between gap-3 text-xs text-muted-foreground">
              <span>{t("Tap up to {count} lines in a row", { count: MAX_CARD_LINES })}</span>
              {selection ? (
                <Button variant="ghost" size="xs" onClick={() => setSelection(null)}>
                  {t("Clear")}
                </Button>
              ) : null}
            </div>
            <ExportLyricList
              lines={lines}
              selection={selection}
              initialIndex={initial?.first ?? 0}
              disabled={false}
              showTimes={false}
              onTap={(index) => setSelection(tapCardLine(lines, selection, index))}
            />
          </div>
        </div>
      </div>

      <DialogFooter className="shrink-0 flex-row justify-end">
        <Button
          variant={canShare ? "outline" : "default"}
          disabled={!ready}
          onClick={() => withImage((file) => saveBlob(file, file.name))}
        >
          <Download />
          {t("Download")}
        </Button>
        {canShare ? (
          <Button disabled={!ready} onClick={() => withImage(share)}>
            <Share2 />
            {t("Share")}
          </Button>
        ) : null}
      </DialogFooter>
    </>
  )
}
