import { Fragment, useEffect, useState } from "react"
import { Download, LoaderCircle } from "lucide-react"
import {
  getAudio,
  getAudioCover,
  getAudioLyricsFile,
  mediaUrl,
  type AudioCoverResponse,
  type AudioResponse,
} from "@/api/audio"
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
import { Label } from "@/components/ui/label"
import { notify } from "@/components/ui/notification-toast"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { fetchCoverBlob } from "@/lib/covers"
import {
  downloadBaseName,
  extensionForMime,
  lyricsExport,
  mp3Size,
  saveBlob,
  zipFiles,
} from "@/lib/download"
import type { Track } from "@/lib/library"
import { getLyrics, parseLrc } from "@/lib/lyrics"
import { formatBytes } from "@/lib/storage"
import { t, useLang } from "@/lib/i18n"

type FileKey = "audio" | "cover" | "lyrics"

type AudioFormat = "mp3" | "original"

type Item = { name: string; blob: Blob }

type TrackDownloadDialogProps = {
  track: Track
  open: boolean
  onOpenChange: (open: boolean) => void
}

const AUDIO_FORMATS = [
  { value: "mp3", label: "MP3" },
  { value: "original", label: "M4A (original)" },
] as const

/** Which of the track's files exist; the audio always does. */
function availableFiles(track: Track): FileKey[] {
  const files: FileKey[] = ["audio"]
  if ((track.coverVersion ?? 0) > 0) files.push("cover")
  if (track.hasLyricsFile || track.lrclibId != null) files.push("lyrics")
  return files
}

/**
 * Only an M4A has a choice of format: it plays in phones and browsers, but older players and car stereos
 * often read nothing but MP3. Other files are downloaded as they are.
 */
function offersMp3(audio: AudioResponse | null) {
  return extensionForMime(audio?.mimeType, "") === "m4a"
}

async function audioItem(track: Track, base: string, format: AudioFormat): Promise<Item> {
  const audio = await getAudio(track.id)
  const url = mediaUrl(audio.signedUrl)
  if (!url) throw new Error(t("Could not resolve the audio URL"))
  const asMp3 = format === "mp3" && offersMp3(audio)
  const response = await fetch(asMp3 ? `${url}&format=mp3` : url)
  if (!response.ok) {
    throw new Error(asMp3 ? t("Could not convert the audio to MP3") : t("Could not download the audio"))
  }
  const blob = await response.blob()
  if (asMp3) return { name: `${base}.mp3`, blob }
  return { name: `${base}.${extensionForMime(audio.mimeType ?? blob.type, "mp3")}`, blob }
}

async function coverItem(track: Track, base: string): Promise<Item> {
  const cover = await getAudioCover(track.id)
  if (!cover.signedUrl) throw new Error(t("Could not find the cover"))
  const blob = await fetchCoverBlob(cover.signedUrl)
  if (!blob) throw new Error(t("Could not download the cover"))
  return { name: `${base}.${extensionForMime(cover.mimeType ?? blob.type, "jpg")}`, blob }
}

/** The user's own file is kept as it is; lyrics from LRCLIB are written out as .lrc or .txt. */
async function lyricsItem(track: Track, base: string): Promise<Item | null> {
  if (track.hasLyricsFile) {
    const file = await getAudioLyricsFile(track.id)
    if (!file.content.trim()) return null
    const extension = parseLrc(file.content).length > 0 ? "lrc" : "txt"
    return { name: `${base}.${extension}`, blob: new Blob([file.content], { type: "text/plain" }) }
  }
  const { lyrics } = await getLyrics(track)
  const exported = lyricsExport(lyrics)
  if (!exported) return null
  return {
    name: `${base}.${exported.extension}`,
    blob: new Blob([exported.content], { type: "text/plain" }),
  }
}

export function TrackDownloadDialog({ track, open, onOpenChange }: TrackDownloadDialogProps) {
  useLang()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("Download")}</DialogTitle>
          <DialogDescription className="truncate">{track.title}</DialogDescription>
        </DialogHeader>
        {open ? <DownloadBody track={track} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function DownloadBody({ track, onDone }: { track: Track; onDone: () => void }) {
  useLang()
  const files = availableFiles(track)
  const [selected, setSelected] = useState<Set<FileKey>>(() => new Set(files))
  const [busy, setBusy] = useState(false)
  const [audio, setAudio] = useState<AudioResponse | null>(null)
  const [cover, setCover] = useState<AudioCoverResponse | null>(null)
  const [format, setFormat] = useState<AudioFormat>("mp3")
  const hasCover = files.includes("cover")

  // for the sizes shown next to each file, and to know if there is a format to choose
  useEffect(() => {
    let stale = false
    void getAudio(track.id)
      .then((value) => !stale && setAudio(value))
      .catch(() => {})
    if (hasCover) {
      void getAudioCover(track.id)
        .then((value) => !stale && setCover(value))
        .catch(() => {})
    }
    return () => {
      stale = true
    }
  }, [track.id, hasCover])

  const asMp3 = format === "mp3" && offersMp3(audio)
  const audioSize = asMp3 ? audio?.duration != null && mp3Size(audio.duration) : audio?.fileSize

  const rows: { key: FileKey; label: string; detail: string }[] = [
    {
      key: "audio",
      label: t("Audio"),
      detail: [asMp3 ? "MP3" : extensionForMime(audio?.mimeType, "").toUpperCase(), audioSize && formatBytes(audioSize)]
        .filter(Boolean)
        .join(" · "),
    },
    {
      key: "cover",
      label: t("Cover"),
      detail: [extensionForMime(cover?.mimeType, "").toUpperCase(), cover?.fileSize != null && formatBytes(cover.fileSize)]
        .filter(Boolean)
        .join(" · "),
    },
    {
      key: "lyrics",
      label: t("Lyrics"),
      detail: track.hasLyricsFile ? t("Your lyrics file") : t("LRC from LRCLIB"),
    },
  ]

  const count = selected.size
  const toggle = (key: FileKey, checked: boolean) =>
    setSelected((previous) => {
      const next = new Set(previous)
      if (checked) next.add(key)
      else next.delete(key)
      return next
    })

  async function download() {
    setBusy(true)
    try {
      const base = downloadBaseName(track)
      const items: Item[] = []
      let missingLyrics = false
      // one after another: each of them is a request the server has to authorize
      if (selected.has("audio")) items.push(await audioItem(track, base, format))
      if (selected.has("cover")) items.push(await coverItem(track, base))
      if (selected.has("lyrics")) {
        const lyrics = await lyricsItem(track, base)
        if (lyrics) items.push(lyrics)
        else missingLyrics = true
      }
      if (items.length === 0) throw new Error(t("There are no lyrics to download for this audio"))

      if (items.length === 1) {
        saveBlob(items[0].blob, items[0].name)
      } else {
        const data = await Promise.all(
          items.map(async (item) => ({
            name: item.name,
            data: new Uint8Array(await item.blob.arrayBuffer()),
          }))
        )
        saveBlob(new Blob([zipFiles(data)], { type: "application/zip" }), `${base}.zip`)
      }
      if (missingLyrics) notify.success(t("Downloaded"), t("No lyrics were found, so they are not included."))
      onDone()
    } catch (cause) {
      notify.error(cause instanceof Error ? cause.message : t("Download failed"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="flex flex-col gap-2">
        {rows
          .filter((row) => files.includes(row.key))
          .map((row) => {
            const id = `download-${track.id}-${row.key}`
            return (
              <Fragment key={row.key}>
                <div className="relative flex items-center gap-3 rounded-lg border px-3 py-2.5 has-data-checked:border-primary/50 has-data-checked:bg-accent/40">
                  <Checkbox
                    id={id}
                    checked={selected.has(row.key)}
                    disabled={busy}
                    onCheckedChange={(checked) => toggle(row.key, checked === true)}
                  />
                  <Label htmlFor={id} className="min-w-0 flex-1 cursor-pointer justify-between gap-3 font-normal after:absolute after:inset-0">
                    <span className="font-medium">{row.label}</span>
                    <span className="truncate text-xs text-muted-foreground">{row.detail}</span>
                  </Label>
                </div>
                {row.key === "audio" && selected.has("audio") && offersMp3(audio) ? (
                  <SegmentedControl
                    aria-label={t("Audio format")}
                    value={format}
                    onValueChange={setFormat}
                    options={AUDIO_FORMATS}
                    disabled={busy}
                    className="flex w-full"
                  />
                ) : null}
              </Fragment>
            )
          })}
        {count > 1 ? (
          <p className="text-xs text-muted-foreground">{t("Several files are downloaded together as a .zip.")}</p>
        ) : null}
      </div>

      <DialogFooter>
        <Button variant="outline" disabled={busy} onClick={onDone}>
          {t("Cancel")}
        </Button>
        <Button disabled={busy || count === 0} onClick={() => void download()}>
          {busy ? <LoaderCircle className="animate-spin" /> : <Download />}
          {count > 1 ? t("Download .zip") : t("Download")}
        </Button>
      </DialogFooter>
    </>
  )
}
