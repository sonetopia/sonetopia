import { useEffect, useRef } from "react"
import { cn } from "cn"
import type { LyricLine } from "@/lib/lyrics"
import { clock } from "@/lib/video-export/frame-kit"
import { OPENING, type Selection } from "@/lib/video-export/lyric-range"
import { t, useLang } from "@/lib/i18n"

/**
 * Every line with words, with the selected ones highlighted. It opens scrolled to `initialIndex` and
 * then stays where the person scrolled it.
 */
export function ExportLyricList({
  lines,
  selection,
  initialIndex,
  hasOpening = false,
  endingIndex = null,
  disabled,
  showTimes = true,
  onTap,
}: {
  lines: LyricLine[]
  selection: Selection | null
  initialIndex: number
  /** There is music before the first words; it can be picked like a line. */
  hasOpening?: boolean
  /** The empty line that stands for the music after the last words; it can be picked too. */
  endingIndex?: number | null
  disabled: boolean
  /** Off for lines that carry no real time. */
  showTimes?: boolean
  onTap: (index: number) => void
}) {
  useLang()
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const list = listRef.current
    const target = list?.querySelector<HTMLElement>(`[data-index="${initialIndex}"]`)
    if (list && target) list.scrollTop = Math.max(0, target.offsetTop - 8)
    // only when the list opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const rows = lines.flatMap((line, index) => {
    const text = line.text.trim() || (index === endingIndex ? t("♪ Until the end of the song") : "")
    return text ? [{ index, time: line.time, text }] : []
  })
  if (hasOpening) rows.unshift({ index: OPENING, time: 0, text: t("♪ From the start of the song") })

  return (
    <ul
      ref={listRef}
      aria-label={t("Lyrics")}
      className="scrollbar-none relative min-h-0 flex-1 divide-y divide-border/60 overflow-y-auto rounded-lg border"
    >
      {rows.map(({ index, time, text }) => {
        const selected = selection !== null && index >= selection.first && index <= selection.last
        return (
          <li key={index}>
            <button
              type="button"
              data-index={index}
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onTap(index)}
              className={cn(
                "flex w-full items-baseline gap-3 px-3 py-2 text-left text-sm leading-snug transition-colors outline-none focus-visible:bg-muted disabled:pointer-events-none",
                selected
                  ? "bg-primary/10 font-medium text-foreground"
                  : "text-muted-foreground hover:bg-muted/60"
              )}
            >
              {showTimes ? (
                <span className="w-9 shrink-0 text-xs tabular-nums opacity-70">{clock(time)}</span>
              ) : null}
              <span className="min-w-0">{text}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
