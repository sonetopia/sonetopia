import { useEffect, useRef, type ReactNode } from "react"
import { cn } from "cn"
import { LoaderCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { usePlayer } from "@/components/player/PlayerProvider"
import { activeLineIndex, useLyrics, type LyricLine } from "@/lib/lyrics"

/** After the user scrolls the lyrics themselves, leave them alone for a moment. */
const MANUAL_SCROLL_HOLD_MS = 4000

function SyncedLyrics({ lines }: { lines: LyricLine[] }) {
  const { position, seek } = usePlayer()
  const listRef = useRef<HTMLOListElement>(null)
  const manualScrollAt = useRef(0)
  const active = activeLineIndex(lines, position)

  useEffect(() => {
    const list = listRef.current
    const line = list?.children[Math.max(active, 0)] as HTMLElement | undefined
    if (!list || !line || Date.now() - manualScrollAt.current < MANUAL_SCROLL_HOLD_MS) return
    list.scrollTo({
      top: line.offsetTop - list.clientHeight / 2 + line.clientHeight / 2,
      behavior: "smooth",
    })
  }, [active])

  const markManual = () => {
    manualScrollAt.current = Date.now()
  }

  return (
    <ol
      ref={listRef}
      onWheel={markManual}
      onTouchMove={markManual}
      className="scrollbar-thin relative min-h-0 flex-1 space-y-1 overflow-y-auto px-4 py-[40%]"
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

export function LyricsPanel() {
  const { current } = usePlayer()
  const { state, retry } = useLyrics(current, true)

  let body: ReactNode
  if (state.status === "error") {
    body = (
      <Message>
        <p>Could not load lyrics.</p>
        <Button variant="outline" size="sm" onClick={retry}>
          Try again
        </Button>
      </Message>
    )
  } else if (state.status !== "ready") {
    body = (
      <Message>
        <LoaderCircle className="size-5 animate-spin" />
        <p>Looking for lyrics…</p>
      </Message>
    )
  } else if (!state.lyrics) {
    body = (
      <Message>
        <p>No lyrics found for this track.</p>
        <p className="text-xs">
          Matching uses the title, artist and duration. Editing the track details may help.
        </p>
      </Message>
    )
  } else if (state.lyrics.kind === "instrumental") {
    body = <Message>This track is instrumental.</Message>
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
        Lyrics from{" "}
        <a
          href="https://lrclib.net"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:no-underline"
        >
          LRCLIB
        </a>
      </p>
    </div>
  )
}
