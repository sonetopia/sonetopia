import { useEffect, useRef, useState, type ReactNode } from "react"
import { cn } from "cn"
import { LoaderCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { usePlayer } from "@/components/player/PlayerProvider"
import { LyricsEditorDialog } from "@/components/player/LyricsEditorDialog"
import { LyricsPickerDialog } from "@/components/player/LyricsPickerDialog"
import { activeLineIndex, type LyricLine, type LyricsState } from "@/lib/lyrics"
import { t, useLang } from "@/lib/i18n"

function SyncedLyrics({ lines }: { lines: LyricLine[] }) {
  const { position, seek } = usePlayer()
  const listRef = useRef<HTMLOListElement>(null)
  const active = activeLineIndex(lines, position)

  // Every line change re-centres the active line, even if the user scrolled away in between.
  // Near the start and end there is nothing to centre against: the browser clamps the scroll,
  // so the first lines stay at the top and the last ones at the bottom.
  useEffect(() => {
    const list = listRef.current
    const line = list?.children[Math.max(active, 0)] as HTMLElement | undefined
    if (!list || !line) return
    list.scrollTo({
      top: line.offsetTop - list.clientHeight / 2 + line.clientHeight / 2,
      behavior: "smooth",
    })
  }, [active])

  return (
    <ol
      ref={listRef}
      className="scrollbar-none relative min-h-0 flex-1 space-y-1 overflow-y-auto px-4 py-2"
    >
      {lines.map((line, index) => (
        <li key={`${line.time}-${index}`}>
          <button
            type="button"
            onClick={() => seek(line.time)}
            className={cn(
              "w-full rounded-md px-2 py-1 text-left text-lg leading-snug font-semibold transition-colors hover:bg-accent/60",
              index === active ? "text-foreground" : "text-muted-foreground/60",
              !line.text && "min-h-6"
            )}
          >
            {line.text || "♪"}
          </button>
        </li>
      ))}
    </ol>
  )
}

function Message({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-8 text-center text-sm text-muted-foreground">
      {children}
    </div>
  )
}

export function LyricsPanel({ state, retry }: { state: LyricsState; retry: () => void }) {
  useLang()
  const { current } = usePlayer()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const findOrWrite = (
    <div className="flex flex-wrap justify-center gap-2">
      <Button variant="outline" size="sm" onClick={() => setPickerOpen(true)}>
        {t("Search lyrics")}
      </Button>
      <Button variant="outline" size="sm" onClick={() => setEditorOpen(true)}>
        {t("Write lyrics")}
      </Button>
    </div>
  )

  let body: ReactNode
  if (state.status === "error") {
    body = (
      <Message>
        <p>
          {state.retryAt
            ? t("LRCLIB is busy right now. Try again in a moment.")
            : t("Could not load lyrics.")}
        </p>
        <Button variant="outline" size="sm" onClick={retry}>
          {t("Try again")}
        </Button>
      </Message>
    )
  } else if (state.status !== "ready") {
    body = (
      <Message>
        <LoaderCircle className="size-5 animate-spin" />
        <p>{t("Looking for lyrics…")}</p>
      </Message>
    )
  } else if (!state.lyrics) {
    body = current?.hasLyricsFile ? (
      <Message>
        <p>{t("Your lyrics file has no readable lines.")}</p>
        {findOrWrite}
      </Message>
    ) : (
      current?.lyricsPinned && current.lrclibId == null ? (
        <Message>
          <p>{t("You marked this track as having no lyrics.")}</p>
          {findOrWrite}
        </Message>
      ) : (
        <Message>
          <p>{t("No lyrics found for this track.")}</p>
          <p className="text-xs">
            {t("Matching uses the title, artist and duration. Search LRCLIB yourself, or write them.")}
          </p>
          {findOrWrite}
        </Message>
      )
    )
  } else if (state.lyrics.kind === "instrumental") {
    body = <Message>{t("This track is instrumental.")}</Message>
  } else if (state.lyrics.kind === "synced") {
    body = <SyncedLyrics lines={state.lyrics.lines} />
  } else {
    body = (
      <p className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-6 py-4 text-base leading-relaxed whitespace-pre-line">
        {state.lyrics.text}
      </p>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {body}
      <p className="shrink-0 px-4 py-2 text-center text-[11px] text-muted-foreground">
        {current?.hasLyricsFile ? (
          t("Your lyrics file")
        ) : (
          <>
            {t("Lyrics from")}{" "}
            <a
              href="https://lrclib.net"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:no-underline"
            >
              LRCLIB
            </a>
          </>
        )}
        {state.status === "ready" && state.lyrics ? (
          <>
            {" · "}
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="underline underline-offset-2 hover:no-underline"
            >
              {current?.hasLyricsFile ? t("Change") : t("Wrong lyrics?")}
            </button>
            {" · "}
            <button
              type="button"
              onClick={() => setEditorOpen(true)}
              className="underline underline-offset-2 hover:no-underline"
            >
              {t("Edit")}
            </button>
          </>
        ) : null}
      </p>
      {current ? (
        <>
          <LyricsPickerDialog
            open={pickerOpen}
            onOpenChange={setPickerOpen}
            track={current}
            currentRecordId={state.status === "ready" ? state.recordId : null}
          />
          <LyricsEditorDialog open={editorOpen} onOpenChange={setEditorOpen} track={current} />
        </>
      ) : null}
    </div>
  )
}
