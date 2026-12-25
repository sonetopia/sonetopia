import { memo, useEffect, useId, useMemo, useRef } from "react"
import { cn } from "cn"
import { SonetopiaMark } from "@/components/shared"
import winningSonArt from "@/assets/winning-son.jpg"
import { PAINTING } from "@/lib/winning-son-painting"
import type { LyricLine } from "@/lib/lyrics"
import type { Track } from "@/lib/library"
import { formatDuration } from "@/lib/library"
import { useCoverUrl } from "@/lib/covers"
import { CinematicTheme } from "@/components/player/animated-lyrics/cinematic"
import { FusionTheme } from "@/components/player/animated-lyrics/fusion"
import {
  buildCodeDocument,
  codeRowForLine,
  glitchText,
  hashText,
  toCodeFilename,
  type AnimatedThemeId,
  type CodePill,
  type CodeRow,
  type CodeTokenKind,
} from "@/lib/animated-lyrics"

export type AnimatedThemeProps = {
  lines: LyricLine[]
  activeIndex: number
  lineProgress: number
  position: number
  track: Track
  /** Seconds the song lasts according to the player, which knows better than the library. */
  duration: number
  isPlaying: boolean
  /** The device cannot keep up, so a theme that can draw less should. */
  isLighter?: boolean
}

const MONO_FONT = '"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Consolas, monospace'

/* -------------------------------------------------------------------------- */
/* 1. "Are ya winning son?" — authentic hand-drawn artwork + anchored lyric   */
/* -------------------------------------------------------------------------- */

function WinningSonTheme({ lines, activeIndex }: AnimatedThemeProps) {
  const current = activeIndex >= 0 ? lines[activeIndex] : null
  const text = current?.text.trim() ?? ""

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#726B73]">
      {/* Fixed 9:16 stage so artwork never shifts or scales when lyric line count changes */}
      <div className="relative aspect-[9/16] h-full max-w-full select-none">
        <img
          src={winningSonArt}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="pointer-events-none size-full object-contain"
        />

        {/* Always-on comic caption next to Dad at the doorway */}
        <p
          aria-hidden="true"
          className="pointer-events-none absolute top-[9%] right-[5%] left-[53%] -rotate-2 text-center font-extrabold tracking-[0.01em] text-[#0d0d0f]/90"
          style={{
            fontFamily: '"Shantell Sans", "Segoe Print", cursive, sans-serif',
            fontSize: "clamp(0.72rem, 1.75vh, 1.05rem)",
            lineHeight: 1.15,
          }}
        >
          Are ya winning, son?
        </p>

        {/* The logo as a hand-drawn painting on the wall, in the same pen as the artwork */}
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${PAINTING.width} ${PAINTING.height}`}
          className="pointer-events-none absolute top-[18%] right-[4.5%] w-[24.4%] overflow-visible"
          fill="none"
          stroke="#0d0d0f"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          {PAINTING.strokes.map((stroke, index) => (
            <path key={index} d={stroke.d} strokeWidth={stroke.width} />
          ))}
        </svg>

        {/* Anchored floor gap between dad's doorway and lying son. Hidden during instrumental
            gaps so the empty note never falls back to Dad's caption. */}
        <div className="pointer-events-none absolute inset-x-[5%] top-[46%] bottom-[33%] flex items-center justify-center text-center">
          {text ? (
            <p
              key={`${activeIndex}-${text}`}
              className="lyrics-paper-enter line-clamp-3 max-w-full -rotate-1 border-2 border-[#0d0d0f] bg-[#ece6d6] px-[0.8em] py-[0.35em] font-extrabold tracking-[0.02em] text-[#0d0d0f] uppercase shadow-[3px_3px_0_#0d0d0f]"
              style={{
                fontFamily: '"Shantell Sans", "Segoe Print", cursive, sans-serif',
                fontSize: "clamp(0.85rem, 2.1vh, 1.35rem)",
                lineHeight: 1.2,
                borderRadius: "255px 14px 225px 14px / 14px 225px 14px 255px",
              }}
            >
              {text}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 2. "Code" — the song as a JavaScript file typed out in an editor           */
/* -------------------------------------------------------------------------- */

// Tokyo Night-flavoured palette: every token kind gets its own hue.
const TOKEN_CLASS: Record<CodeTokenKind, string> = {
  keyword: "text-[#bb9af7]",
  control: "text-[#f7768e] italic",
  fn: "text-[#7aa2f7]",
  string: "text-[#9ece6a]",
  number: "text-[#ff9e64]",
  type: "text-[#2ac3de]",
  property: "text-[#73daca]",
  operator: "text-[#89ddff]",
  punct: "text-[#a9b1d6]",
  comment: "text-[#565f89] italic",
  ident: "text-[#c0caf5]",
  constant: "text-[#e0af68] italic",
}

// VS Code's default bracket-pair colours.
const BRACKET_CLASS = ["text-[#ffd700]", "text-[#da70d6]", "text-[#179fff]"]

const PILL_CLASS: Record<CodePill["tone"], string> = {
  emerald: "text-emerald-400/70",
  rose: "text-rose-400/70",
  amber: "text-amber-400/70",
  violet: "text-violet-400/70",
}

type Segment = { className: string; text: string; squiggle?: boolean }

/** Splits rows into coloured segments, colouring brackets by nesting depth across the file. */
function toSegmentRows(rows: CodeRow[]): Segment[][] {
  let depth = 0
  return rows.map((row) => {
    const segments: Segment[] = []
    for (const token of row.tokens) {
      if (token.kind !== "punct") {
        segments.push({
          className: TOKEN_CLASS[token.kind],
          text: token.text,
          squiggle: token.squiggle,
        })
        continue
      }
      let buffer = ""
      const flush = () => {
        if (buffer) segments.push({ className: TOKEN_CLASS.punct, text: buffer })
        buffer = ""
      }
      for (const ch of token.text) {
        if (ch === "(" || ch === "[" || ch === "{") {
          flush()
          segments.push({ className: BRACKET_CLASS[depth % 3], text: ch })
          depth += 1
        } else if (ch === ")" || ch === "]" || ch === "}") {
          flush()
          depth = Math.max(0, depth - 1)
          segments.push({ className: BRACKET_CLASS[depth % 3], text: ch })
        } else {
          buffer += ch
        }
      }
      flush()
    }
    return segments
  })
}

function sliceSegments(segments: Segment[], visibleChars: number) {
  let remaining = visibleChars
  const out: Segment[] = []
  for (const segment of segments) {
    if (remaining <= 0) break
    const text = segment.text.slice(0, remaining)
    remaining -= text.length
    out.push({ ...segment, text })
  }
  return out
}

type RowState = "past" | "active"

type CodeLineProps = {
  number: number
  row: CodeRow
  segments: Segment[]
  state: RowState
  visibleChars: number
}

const CodeLine = memo(function CodeLine({
  number,
  row,
  segments,
  state,
  visibleChars,
}: CodeLineProps) {
  const isActive = state === "active"
  const shown = isActive ? sliceSegments(segments, visibleChars) : segments
  const plain = segments.map((segment) => segment.text).join("")

  const content = (
    <>
      {/* Git gutter: typed lines show up as "added" */}
      <span aria-hidden="true" className="w-[3px] shrink-0 self-stretch bg-[#41a6b5]/70" />
      <span
        className={cn(
          "w-9 shrink-0 pr-3 text-right tabular-nums select-none sm:w-12 sm:pr-4",
          isActive ? "text-[#c0caf5]" : "text-[#3b4261]"
        )}
      >
        {number}
      </span>
      {Array.from({ length: row.indent }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={cn(
            "w-[2ch] shrink-0 self-stretch border-l",
            isActive ? "border-[#3b4261]" : "border-[#292e42]"
          )}
        />
      ))}
      {/* Phones scroll long lines sideways like an editor; wider screens wrap them. */}
      <span className="flex-1 whitespace-pre sm:min-w-0 sm:break-words sm:whitespace-pre-wrap">
        {shown.map((segment, i) => (
          <span
            key={i}
            className={cn(segment.className, segment.squiggle && "lyrics-code-squiggle")}
          >
            {segment.text}
          </span>
        ))}
        {isActive ? (
          <span
            aria-hidden="true"
            data-code-caret
            className="lyrics-caret ml-px inline-block h-[1.15em] w-[2px] translate-y-[0.2em] bg-[#c0caf5]"
          />
        ) : null}
        {row.pill && (!isActive || visibleChars >= plain.length) ? (
          // Like an editor's inline diagnostic (Error Lens): quiet, italic, after the code.
          <span
            aria-hidden="true"
            className={cn(
              "lyrics-code-pill-enter ml-4 text-[0.85em] italic select-none",
              PILL_CLASS[row.pill.tone]
            )}
          >
            {"// "}
            {row.pill.label}
          </span>
        ) : null}
        {plain.length === 0 && !isActive ? "\u00A0" : null}
      </span>
    </>
  )

  const className = cn(
    "flex w-full items-stretch pr-4 text-left",
    isActive && "bg-[#292e42]/70"
  )

  return (
    <div data-code-row={number - 1} className={className}>
      {content}
    </div>
  )
})

const Minimap = memo(function Minimap({
  segmentRows,
  cursorRow,
}: {
  segmentRows: Segment[][]
  cursorRow: number
}) {
  return (
    <div
      aria-hidden="true"
      className="hidden w-20 shrink-0 overflow-hidden border-l border-[#16161e] py-6 md:block"
    >
      {segmentRows.map((segments, index) => (
        <div
          key={index}
          className={cn(
            "flex h-[3px] gap-px overflow-hidden px-2",
            index === cursorRow && "bg-[#3b4261]",
            "opacity-80"
          )}
        >
          {segments
            .filter((segment) => segment.text.trim())
            .map((segment, i) => (
              <span
                key={i}
                className={cn("h-[2px] shrink-0 rounded-full bg-current", segment.className)}
                style={{ width: Math.min(60, segment.text.length * 1.4) }}
              />
            ))}
        </div>
      ))}
    </div>
  )
})

function CodeTheme({ lines, activeIndex, lineProgress, track, duration }: AnimatedThemeProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const filename = useMemo(() => toCodeFilename(track.title), [track.title])
  const rows = useMemo(
    () =>
      buildCodeDocument(lines, {
        title: track.title,
        artist: track.artist,
        duration,
      }),
    [lines, track.title, track.artist, duration]
  )
  const segmentRows = useMemo(() => toSegmentRows(rows), [rows])
  const firstLyricRow = useMemo(() => rows.findIndex((row) => row.kind === "lyric"), [rows])
  const { row: activeRow, own: typingOwnRow } = useMemo(
    () => codeRowForLine(rows, activeIndex),
    [rows, activeIndex]
  )
  // Before the first lyric the header is already "written"; the cursor waits at the first line.
  const cursorRow = activeRow >= 0 ? activeRow : Math.max(0, firstLyricRow)
  // Only what has been typed exists: the file grows downward like a real editor session.
  const writtenRows = cursorRow + 1
  const writtenSegments = useMemo(
    () => segmentRows.slice(0, writtenRows),
    [segmentRows, writtenRows]
  )

  const activeChars =
    activeRow >= 0
      ? segmentRows[activeRow].reduce((sum, segment) => sum + segment.text.length, 0)
      : 0
  // Finish typing at ~70% of the line window so the finished statement lingers.
  // (A silent line with no row of its own leaves the last written line as it is.)
  const revealRatio = typingOwnRow ? Math.min(1, lineProgress / 0.7) : 1
  const visibleChars = activeRow >= 0 ? Math.max(1, Math.ceil(activeChars * revealRatio)) : 0
  const typing = activeRow >= 0 && revealRatio < 1
  const section = rows[cursorRow]?.section ?? null
  const column = (rows[cursorRow]?.indent ?? 0) * 2 + visibleChars + 1
  // Re-check scrolling when the typed line wraps onto a new visual line, not every frame.
  const wrapStep = Math.floor(visibleChars / 32)

  useEffect(() => {
    const container = scrollRef.current
    const row = container?.querySelector<HTMLElement>(`[data-code-row="${cursorRow}"]`)
    if (!container || !row) return
    const top = row.offsetTop
    const bottom = top + row.offsetHeight
    const view = container.clientHeight
    // Scroll only as far as needed to keep the cursor in the middle of the view (clear of the floating dock),
    // like an editor following the caret, instead of re-centring on every line.
    if (bottom > container.scrollTop + view * 0.6) {
      container.scrollTo({ top: bottom - view * 0.6, behavior: "smooth" })
    } else if (top < container.scrollTop) {
      container.scrollTo({ top: Math.max(0, top - view * 0.25), behavior: "smooth" })
    }
  }, [cursorRow, wrapStep])

  // Phones do not wrap lines, so follow the caret sideways: keep it in view while typing and
  // slide back to the gutter when a new line starts.
  useEffect(() => {
    const container = scrollRef.current
    if (!container || container.scrollWidth <= container.clientWidth) return
    const caret = container.querySelector<HTMLElement>("[data-code-caret]")
    if (!caret) return
    const box = container.getBoundingClientRect()
    const right = caret.getBoundingClientRect().right
    const margin = 24
    if (visibleChars <= 1) {
      container.scrollTo({ left: 0, behavior: "smooth" })
    } else if (right > box.right - margin) {
      container.scrollLeft += right - (box.right - margin)
    }
  }, [cursorRow, visibleChars])

  return (
    <div
      className="flex h-full w-full items-center justify-center p-3 sm:p-6"
      style={{ fontFamily: MONO_FONT, fontVariantLigatures: "contextual" }}
    >
      <div className="flex h-full w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-white/[0.06] bg-[#1a1b26] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]">
        {/* Title bar */}
        <div className="relative flex shrink-0 items-center bg-[#16161e] px-4 py-2.5 text-[11px] text-[#565f89]">
          <div className="flex items-center gap-2">
            <span className="size-3 rounded-full bg-[#ff5f57]" />
            <span className="size-3 rounded-full bg-[#febc2e]" />
            <span className="size-3 rounded-full bg-[#28c840]" />
          </div>
          <span className="absolute inset-x-24 flex items-center justify-center gap-1.5">
            <SonetopiaMark className="size-3.5 shrink-0 text-[#f7824c]" />
            {/* The brand stays whole; only a very long song title is cut short. */}
            <span className="flex min-w-0">
              <span className="truncate">{filename}</span>
              <span className="shrink-0 whitespace-pre"> — Sonetopia</span>
            </span>
          </span>
        </div>

        {/* Tabs */}
        <div className="flex shrink-0 items-end bg-[#16161e] text-xs">
          <div className="flex items-center gap-2 border-t-2 border-[#7aa2f7] bg-[#1a1b26] px-4 py-2 text-[#c0caf5]">
            <span className="rounded-[3px] bg-[#f7df1e] px-1 text-[9px] leading-[14px] font-bold text-black">
              JS
            </span>
            <span className="max-w-48 truncate">{filename}</span>
            <span className="w-3 text-center text-[#a9b1d6]">{typing ? "●" : "×"}</span>
          </div>
          <div className="hidden items-center gap-2 border-t-2 border-transparent px-4 py-2 text-[#565f89] sm:flex">
            <span className="text-[10px] text-[#e0af68]">♪</span>
            <span>lyrics.lrc</span>
          </div>
        </div>

        {/* Breadcrumb */}
        <div className="flex shrink-0 items-center gap-1.5 truncate border-b border-[#16161e] px-4 py-1.5 text-[11px] text-[#565f89]">
          <span>src</span>
          <span>›</span>
          <span>lyrics</span>
          <span>›</span>
          <span className="text-[#a9b1d6]">{filename}</span>
          {section ? (
            <>
              <span>›</span>
              <span className="text-[#bb9af7]">ƒ</span>
              <span className="text-[#a9b1d6]">{section}</span>
            </>
          ) : null}
        </div>

        {/* Editor */}
        <div className="flex min-h-0 flex-1">
          <div
            ref={scrollRef}
            className="scrollbar-none relative min-h-0 flex-1 overflow-x-auto overflow-y-auto py-4 text-[13px] leading-6 sm:py-6 sm:text-[15px] sm:leading-7"
          >
            {/* Below sm the rows share the width of the longest line, so the active-row
                highlight spans the whole scrollable width. */}
            <div className="w-max min-w-full sm:w-full">
            {rows.slice(0, writtenRows).map((row, index) => {
              const isCursor = index === cursorRow
              return (
                <CodeLine
                  key={index}
                  number={index + 1}
                  row={row}
                  segments={segmentRows[index]}
                  state={isCursor ? "active" : "past"}
                  visibleChars={isCursor ? visibleChars : 0}
                />
              )
            })}
            </div>
            {/* The cursor is always the last line, so without room below it the view could
                never scroll far enough to lift it clear of the floating dock. */}
            <div aria-hidden="true" className="h-[40%]" />
          </div>
          <Minimap segmentRows={writtenSegments} cursorRow={cursorRow} />
        </div>

        {/* Status bar */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[#16161e] bg-[#16161e] px-3 py-1 text-[11px] text-[#565f89]">
          <div className="flex min-w-0 items-center gap-3">
            <span className="shrink-0 whitespace-nowrap text-[#7aa2f7]">⎇ main</span>
            <span className="hidden sm:inline">⊗ 0 ⚠ 0</span>
            <span className="truncate">♪ {track.artist}</span>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="tabular-nums">
              Ln {cursorRow + 1}, Col {column}
            </span>
            <span className="hidden sm:inline">Spaces: 2</span>
            <span className="hidden sm:inline">UTF-8</span>
            <span className="text-[#7aa2f7]">JavaScript</span>
          </div>
        </div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 3. "Distorted" — found-footage VHS: lines tune in out of static             */
/* -------------------------------------------------------------------------- */

function osdTime(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`
}

/** Words never break apart; letters sit on a slightly uneven, hand-cut baseline. */
function ShakenWords({
  text,
  seed,
  hauntedWord,
}: {
  text: string
  seed: number
  hauntedWord: number
}) {
  const words = text.split(" ")
  const offsets = words.map((_, i) =>
    words.slice(0, i).reduce((sum, word) => sum + word.length + 1, 0)
  )
  return (
    <>
      {words.map((word, wordIndex) => (
        <span key={wordIndex}>
          {wordIndex > 0 ? " " : null}
          <span
            className={cn(
              "inline-block whitespace-nowrap",
              wordIndex === hauntedWord && "lyrics-flicker text-[#ff2a4f]"
            )}
          >
            {Array.from(word).map((ch, i) => {
              const h = Math.abs(
                Math.imul(seed + 3, 2246822519) ^ Math.imul(offsets[wordIndex] + i + 11, 3266489917)
              )
              const dy = ((h % 5) - 2) * 0.6
              const rot = (((h >> 4) % 5) - 2) * 0.6
              return (
                <span
                  key={i}
                  className="inline-block"
                  style={{ transform: `translateY(${dy}px) rotate(${rot}deg)` }}
                >
                  {ch}
                </span>
              )
            })}
          </span>
        </span>
      ))}
    </>
  )
}

/** One word per line is "wrong": it bleeds red and flickers. */
function pickHauntedWord(text: string): number {
  const words = text.split(" ")
  if (words.length < 3) return -1
  const candidates = words.map((w, i) => (w.length >= 4 ? i : -1)).filter((i) => i >= 0)
  if (candidates.length === 0) return -1
  return candidates[hashText(text) % candidates.length]
}

function DistortedTheme({
  lines,
  activeIndex,
  lineProgress,
  position,
  isPlaying,
}: AnimatedThemeProps) {
  const warpId = useId().replace(/:/g, "")
  const grainId = `${warpId}-grain`
  const current = activeIndex >= 0 ? lines[activeIndex] : null
  // Collapse whitespace so glitched and clean text split into the same words.
  const text = current?.text.trim().replace(/\s+/g, " ") || ""
  const prev = activeIndex > 0 ? lines[activeIndex - 1]?.text.trim() : ""

  // 5 ticks/s keeps the noise alive without strobing.
  const tick = isPlaying ? Math.floor(position * 5) : 0
  // The line arrives corrupted and tunes in over the first ~22% of its window.
  const entry = lineProgress < 0.22 ? 1 - lineProgress / 0.22 : 0
  // Rare, short relapses mid-line (~1 tick in 23) keep it uneasy.
  const relapse =
    isPlaying && entry === 0 && text && hashText(`${activeIndex}:${tick}`) % 23 === 0 ? 0.3 : 0
  const intensity = isPlaying ? Math.max(entry, relapse) : 0

  const displayText = text ? glitchText(text, activeIndex * 31 + tick, intensity * 0.9) : ""
  const hauntedWord = text ? pickHauntedWord(text) : -1

  const aberration = 1.2 + intensity * 5
  const warpScale = isPlaying ? 1.5 + intensity * 12 : 0
  const tearOffset = ((hashText(`t${tick}`) % 2 === 0 ? 1 : -1) * intensity * 16).toFixed(1)
  const tearTop = 20 + (hashText(`b${tick}`) % 45)

  return (
    <div
      className={cn(
        "relative flex h-full w-full items-center justify-center overflow-hidden bg-[#08070a] px-6 text-[#ecebe8]",
        isPlaying && entry > 0.75 && "lyrics-distort-shake"
      )}
      style={{
        backgroundImage:
          "radial-gradient(ellipse at 50% 50%, rgba(110, 10, 28, 0.2) 0%, rgba(8, 7, 10, 0) 60%)",
      }}
    >
      <svg className="absolute size-0" aria-hidden="true">
        <defs>
          <filter id={warpId} x="-10%" y="-30%" width="120%" height="160%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.012 0.09"
              numOctaves="1"
              seed={(tick % 24) + 1}
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale={warpScale}
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
          <filter id={grainId}>
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={(tick % 9) + 1} />
            <feColorMatrix type="saturate" values="0" />
          </filter>
        </defs>
      </svg>

      {/* The logo as a faint ghost on the tape */}
      <SonetopiaMark
        className="pointer-events-none absolute top-1/2 left-1/2 aspect-square h-[62%] w-auto -translate-x-1/2 -translate-y-1/2 text-white opacity-[0.05]"
      />

      {/* Film grain */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 size-full opacity-[0.07] mix-blend-screen"
      >
        <rect width="100%" height="100%" filter={`url(#${grainId})`} />
      </svg>

      {/* Scanlines */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, transparent 0px, transparent 2px, rgba(0,0,0,0.6) 3px)",
        }}
      />

      {/* VHS tracking band */}
      <div
        aria-hidden="true"
        className="lyrics-vhs-roll pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b from-transparent via-white/[0.045] to-transparent"
        style={{ animationPlayState: isPlaying ? "running" : "paused" }}
      />

      {/* Vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: "radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,0.85) 100%)",
        }}
      />

      {/* On-screen display */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 p-5 text-xl tracking-[0.12em] text-white/70 sm:p-7 sm:text-2xl"
        style={{
          fontFamily: '"VT323", ui-monospace, monospace',
          textShadow: "0 0 6px rgba(255,255,255,0.35)",
        }}
      >
        <span className="absolute top-5 left-5 sm:top-7 sm:left-7">
          {isPlaying ? "PLAY ▶" : "PAUSE ❚❚"}
        </span>
        <span className="absolute top-5 left-1/2 hidden -translate-x-1/2 sm:top-7 sm:block">
          SONETOPIA
        </span>
        <span className="lyrics-flicker absolute top-5 right-5 text-[#ff2a4f]/80 sm:top-7 sm:right-7">
          ● REC
        </span>
        <span className="absolute bottom-5 left-5 tabular-nums sm:bottom-7 sm:left-7">
          SP {osdTime(position)}
        </span>
        <span className="absolute right-5 bottom-5 sm:right-7 sm:bottom-7">AM 3:33</span>
      </div>

      <div className="relative z-10 flex max-w-4xl flex-col items-center gap-6 text-center">
        {/* After-image of the previous line */}
        <p
          aria-hidden="true"
          className="max-w-2xl -skew-x-6 text-sm font-semibold tracking-[0.3em] text-white/[0.13] uppercase blur-[1px] sm:text-base"
        >
          {prev || " "}
        </p>

        {displayText ? (
          <div key={activeIndex} className="lyrics-ghost-enter relative">
            {/* A single horizontal tear while the signal is bad */}
            {intensity > 0.35 ? (
              <p
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 text-3xl leading-tight font-extrabold tracking-tight text-white/80 uppercase sm:text-5xl"
                style={{
                  clipPath: `inset(${tearTop}% 0 ${100 - tearTop - 12}% 0)`,
                  transform: `translateX(${tearOffset}px)`,
                }}
              >
                <ShakenWords text={displayText} seed={activeIndex} hauntedWord={hauntedWord} />
              </p>
            ) : null}
            <p
              className="relative text-3xl leading-tight font-extrabold tracking-tight uppercase sm:text-5xl"
              style={{
                filter: warpScale > 0 ? `url(#${warpId})` : undefined,
                textShadow: `${-aberration}px 0 0 rgba(255, 32, 80, 0.7), ${aberration}px 0 0 rgba(0, 220, 255, 0.55), 0 0 28px rgba(255, 32, 80, 0.18)`,
              }}
            >
              <ShakenWords text={displayText} seed={activeIndex} hauntedWord={hauntedWord} />
            </p>
          </div>
        ) : (
          <p
            className="lyrics-flicker text-3xl tracking-[0.35em] text-white/45"
            style={{ fontFamily: '"VT323", ui-monospace, monospace' }}
          >
            NO SIGNAL
          </p>
        )}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 4. "Chat Log" — DM conversation bubbles with typing indicator              */
/* -------------------------------------------------------------------------- */

function ChatTheme({ lines, activeIndex, lineProgress, track }: AnimatedThemeProps) {
  const listRef = useRef<HTMLDivElement>(null)
  const coverUrl = useCoverUrl(track)

  const sides = useMemo(() => {
    const result: ("left" | "right")[] = []
    let side: "left" | "right" = "left"
    let streak = 0
    for (let i = 0; i < lines.length; i++) {
      const gap = i > 0 ? lines[i].time - lines[i - 1].time : 0
      if (i > 0 && (gap > 4.5 || streak >= 3)) {
        side = side === "left" ? "right" : "left"
        streak = 0
      }
      result.push(side)
      if (lines[i].text.trim()) streak += 1
    }
    return result
  }, [lines])

  const visible = useMemo(() => {
    if (activeIndex < 0) return []
    // The whole conversation so far stays scrollable, like the code theme keeps its whole file.
    return lines
      .slice(0, activeIndex + 1)
      .map((line, index) => ({ line, index, side: sides[index] }))
      .filter(({ line }) => Boolean(line.text.trim()))
  }, [lines, activeIndex, sides])

  // The next sender starts typing as the current line winds down (or during a silence).
  const nextIndex = activeIndex + 1
  const nextText = lines[nextIndex]?.text.trim() ?? ""
  const currentEmpty = activeIndex < 0 || !lines[activeIndex]?.text.trim()
  const typingStart = currentEmpty ? 0 : 0.6
  const typingSide = nextText && lineProgress >= typingStart ? sides[nextIndex] : null
  // "Me" (right side) visibly types the next lyric into the composer before sending it.
  const draftRatio = typingSide === "right" ? (lineProgress - typingStart) / (1 - typingStart) : 0
  const draft = typingSide === "right" ? nextText.slice(0, Math.ceil(nextText.length * draftRatio)) : ""

  useEffect(() => {
    const el = listRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" })
  }, [activeIndex, typingSide])

  return (
    <div className="flex h-full w-full items-center justify-center p-3 sm:p-6">
      <div className="flex h-full w-full max-w-2xl flex-col overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-sm">
        {/* App bar: the brand sits in the panel above the conversation */}
        <div className="flex shrink-0 items-center gap-2 border-b bg-muted/50 px-4 py-2.5">
          <SonetopiaMark className="size-5 text-primary" />
          <span className="text-sm font-semibold">Sonetopia</span>
          <span className="ml-auto text-xs text-muted-foreground">Messages</span>
        </div>

        {/* Conversation header */}
        <div className="flex shrink-0 items-center gap-3 border-b px-4 py-3">
          <div className="relative size-9 shrink-0">
            {coverUrl ? (
              <img src={coverUrl} alt="" className="size-full rounded-full object-cover" />
            ) : (
              <div className="flex size-full items-center justify-center rounded-full bg-muted text-sm font-semibold text-muted-foreground">
                {track.artist.trim().charAt(0).toUpperCase() || "♪"}
              </div>
            )}
            <span className="absolute right-0 bottom-0 size-2.5 rounded-full bg-emerald-500 ring-2 ring-card" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{track.artist}</p>
            <p
              className={cn(
                "truncate text-xs",
                typingSide === "left" ? "text-primary" : "text-muted-foreground"
              )}
            >
              {typingSide === "left" ? "typing…" : "online"}
            </p>
          </div>
        </div>

        <div className="relative flex min-h-0 flex-1 flex-col">
          {/* The date chip floats over the messages; bubbles fade out beneath it. */}
          <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-4">
            <span className="max-w-full truncate rounded-full bg-muted px-3 py-1 text-[11px] text-muted-foreground">
              Today · {track.title}
            </span>
          </div>
          <div
            ref={listRef}
            className="scrollbar-none flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-12 pb-4 [mask-image:linear-gradient(to_bottom,transparent_0.75rem,black_3rem)]"
          >
            {visible.map(({ line, index, side }, i) => {
              const isFirst = visible[i - 1]?.side !== side
              const isLast = visible[i + 1]?.side !== side
              const mine = side === "right"
              return (
                <div
                  key={`${line.time}-${index}`}
                  className={cn(
                    "flex flex-col",
                    mine ? "items-end" : "items-start",
                    isFirst ? "mt-3" : "mt-0.5"
                  )}
                >
                  <div
                    className={cn(
                      "lyrics-bubble-enter max-w-[80%] rounded-[1.1rem] px-3.5 py-2 text-left text-sm leading-snug sm:text-[0.95rem]",
                      mine ? "bg-primary text-primary-foreground" : "bg-muted text-foreground",
                      // Grouped bubbles tuck their inner corners together.
                      mine && !isFirst && "rounded-tr-md",
                      mine && !isLast && "rounded-br-md",
                      !mine && !isFirst && "rounded-tl-md",
                      !mine && !isLast && "rounded-bl-md"
                    )}
                  >
                    {line.text}
                  </div>
                  {isLast ? (
                    <span className="mt-1 px-1 text-[10px] tabular-nums text-muted-foreground">
                      {formatDuration(line.time)}
                      {mine && index !== activeIndex ? " · Read" : ""}
                    </span>
                  ) : null}
                </div>
              )
            })}

            {/* The slot keeps its height whether or not the indicator shows. If it came and went,
                the list would change height twice per line and the auto-scroll would jump. */}
            <div className="mt-3 flex h-9 shrink-0 items-start">
              {typingSide === "left" || (activeIndex < 0 && !typingSide) ? (
                <div className="lyrics-bubble-enter inline-flex h-9 items-center gap-1 rounded-[1.1rem] bg-muted px-4">
                  <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/70 [animation-delay:0ms]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/70 [animation-delay:150ms]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-muted-foreground/70 [animation-delay:300ms]" />
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Composer */}
        <div className="flex shrink-0 items-center gap-2 border-t px-3 py-2.5">
          <div className="flex min-h-9 min-w-0 flex-1 items-center rounded-full border bg-background px-4 text-sm">
            {draft ? (
              <span className="truncate">
                {draft}
                <span
                  aria-hidden="true"
                  className="lyrics-caret ml-px inline-block h-[1em] w-px translate-y-[0.15em] bg-foreground"
                />
              </span>
            ) : (
              <span className="truncate text-muted-foreground">Message {track.artist}…</span>
            )}
          </div>
          <span
            aria-hidden="true"
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full text-sm transition-colors",
              draft ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
            )}
          >
            ↑
          </span>
        </div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 5. "Kinetic Cover" — ambient blurred cover + word-progression typography   */
/* -------------------------------------------------------------------------- */

function KineticTheme({ lines, activeIndex, lineProgress, track, isPlaying }: AnimatedThemeProps) {
  const coverUrl = useCoverUrl(track)
  const prev = activeIndex > 0 ? lines[activeIndex - 1]?.text.trim() : ""
  const current = activeIndex >= 0 ? lines[activeIndex]?.text.trim() ?? "" : ""
  const next =
    activeIndex >= 0 && activeIndex + 1 < lines.length ? lines[activeIndex + 1]?.text.trim() : ""
  const words = current ? current.split(/\s+/) : []
  // Light every word by ~80% of the line window, so trailing silence doesn't leave words dim.
  const reveal = Math.min(1, lineProgress / 0.8)
  const activeWord = words.length > 0 ? Math.min(words.length - 1, Math.floor(reveal * words.length)) : -1

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#110e14] px-6 text-white sm:px-12">
      {coverUrl ? (
        <img
          src={coverUrl}
          alt=""
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 size-full scale-125 object-cover opacity-50 blur-3xl saturate-150",
            isPlaying && "lyrics-ambient-drift"
          )}
        />
      ) : (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 opacity-70",
            isPlaying && "lyrics-ambient-drift"
          )}
          style={{
            background:
              "radial-gradient(circle at 25% 30%, #7c2d12 0%, transparent 55%), radial-gradient(circle at 78% 70%, #312e81 0%, transparent 55%)",
          }}
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-linear-to-b from-black/35 via-black/45 to-black/70"
      />

      <div className="pointer-events-none absolute inset-x-0 top-4 z-10 flex items-center justify-center gap-2 text-white/80 sm:top-6">
        <SonetopiaMark className="size-5" />
        <span className="text-xs font-semibold tracking-[0.3em] uppercase">Sonetopia</span>
      </div>

      <div className="relative z-10 flex max-w-3xl flex-col items-center gap-6 text-center">
        <p className="min-h-7 text-lg font-semibold text-white/35 blur-[0.6px] transition-all duration-500 sm:text-xl">
          {prev || " "}
        </p>

        <p
          key={`${activeIndex}-${current}`}
          className="lyrics-paper-enter text-3xl leading-tight font-extrabold tracking-tight sm:text-5xl"
        >
          {words.length > 0 ? (
            words.map((word, idx) => (
              <span
                key={`${idx}-${word}`}
                className={cn(
                  "inline-block transition-all duration-200",
                  idx <= activeWord
                    ? "text-white drop-shadow-[0_2px_18px_rgba(255,255,255,0.28)]"
                    : "text-white/40"
                )}
              >
                {word}
                {idx < words.length - 1 ? " " : ""}
              </span>
            ))
          ) : (
            <span className="text-white/50">♪</span>
          )}
        </p>

        <p className="min-h-7 text-base font-medium text-white/30 blur-[0.8px] transition-all duration-500 sm:text-lg">
          {next || " "}
        </p>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 6. "Vinyl Liner" — spinning record + clean liner-note typography           */
/* -------------------------------------------------------------------------- */

function VinylTheme({ lines, activeIndex, track, isPlaying }: AnimatedThemeProps) {
  const coverUrl = useCoverUrl(track)
  const firstSungIndex = useMemo(() => lines.findIndex((line) => line.text.trim()), [lines])
  const isIntro = activeIndex < 0 || (firstSungIndex > 0 && activeIndex < firstSungIndex)
  const prev = activeIndex > 0 ? lines[activeIndex - 1]?.text.trim() : ""
  const current = activeIndex >= 0 ? lines[activeIndex]?.text.trim() ?? "" : ""
  const next =
    activeIndex >= 0 && activeIndex + 1 < lines.length ? lines[activeIndex + 1]?.text.trim() : ""
  const pad = (n: number) => String(n).padStart(2, "0")

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-6 text-foreground sm:px-10">
      {/* Rigid grid locks the disc size & position regardless of lyric length */}
      <div className="grid w-full max-w-4xl grid-cols-1 place-items-center gap-8 sm:grid-cols-[240px_1fr] sm:gap-12">
        <div className="relative size-44 shrink-0 sm:size-60">
          <div
            className="lyrics-vinyl-spin relative flex size-full items-center justify-center rounded-full shadow-[0_20px_50px_-10px_rgba(0,0,0,0.9)]"
            style={{
              animationPlayState: isPlaying ? "running" : "paused",
              background:
                "repeating-radial-gradient(circle, #18181b 0px, #18181b 2px, #232326 3px, #111113 4px)",
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full opacity-25"
              style={{
                background:
                  "conic-gradient(from 45deg, transparent 0deg, rgba(255,255,255,0.45) 35deg, transparent 70deg, transparent 180deg, rgba(255,255,255,0.3) 215deg, transparent 250deg)",
              }}
            />
            <div className="relative size-18 overflow-hidden rounded-full border-2 border-neutral-900 bg-amber-700/80 shadow-inner sm:size-24">
              {coverUrl ? (
                <img src={coverUrl} alt="" className="size-full object-cover" />
              ) : (
                <div className="flex size-full items-center justify-center text-amber-50">
                  <SonetopiaMark className="size-[62%]" />
                </div>
              )}
              <span
                aria-hidden="true"
                className="absolute top-1/2 left-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-background ring-1 ring-white/20"
              />
            </div>
          </div>

          {/* Tonearm: rests on the record while playing, swings off when paused */}
          <svg
            aria-hidden="true"
            viewBox="0 0 60 110"
            className="pointer-events-none absolute -top-[6%] -right-[10%] h-[78%] text-muted-foreground transition-transform duration-700 ease-out"
            style={{
              transformOrigin: "80% 9%",
              transform: `rotate(${isPlaying ? 0 : -24}deg)`,
            }}
          >
            <circle cx="48" cy="10" r="8" className="fill-muted stroke-border" strokeWidth="1.5" />
            <circle cx="48" cy="10" r="3" fill="currentColor" />
            <path
              d="M48 10 L40 70 Q38 84 28 92"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <rect
              x="18"
              y="88"
              width="14"
              height="9"
              rx="1.5"
              fill="currentColor"
              transform="rotate(-35 25 92)"
            />
          </svg>
        </div>

        {/* Fixed-height lyric box prevents vertical reflow */}
        <div className="flex h-56 w-full flex-col justify-center text-center sm:h-72 sm:text-left">
          <div
            className="mb-5 flex items-center justify-center gap-3 text-[10px] tracking-[0.18em] text-muted-foreground uppercase sm:justify-start"
            style={{ fontFamily: MONO_FONT }}
          >
            <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-primary">
              <SonetopiaMark className="size-3.5" />
              Sonetopia
            </span>
            <span className="h-px w-6 shrink-0 bg-border" />
            <span className="min-w-0 truncate">{track.artist}</span>
            <span className="ml-auto hidden shrink-0 whitespace-nowrap tabular-nums sm:inline">
              {pad(Math.max(0, activeIndex) + 1)} / {pad(lines.length)}
            </span>
          </div>
          <p className="mb-2 line-clamp-1 min-h-6 text-base font-medium text-muted-foreground/60 sm:text-lg">
            {prev || " "}
          </p>
          <p
            key={`${activeIndex}-${current}`}
            className="lyrics-paper-enter line-clamp-3 text-[1.85rem] leading-[1.1] font-semibold tracking-[-0.025em] text-balance sm:text-[2.5rem]"
          >
            {current ||
              (isIntro ? (
                <span className="text-muted-foreground">{track.title}</span>
              ) : (
                <span className="text-muted-foreground/45">♪</span>
              ))}
          </p>
          <p className="mt-3 line-clamp-1 min-h-6 text-base font-medium text-muted-foreground/50 sm:text-lg">
            {next || " "}
          </p>
        </div>
      </div>
    </div>
  )
}

export function AnimatedLyricsStage({
  theme,
  ...props
}: AnimatedThemeProps & { theme: AnimatedThemeId }) {
  switch (theme) {
    case "winning-son":
      return <WinningSonTheme {...props} />
    case "code":
      return <CodeTheme {...props} />
    case "cinematic":
      return <CinematicTheme {...props} />
    case "fusion":
      return <FusionTheme {...props} />
    case "distorted":
      return <DistortedTheme {...props} />
    case "chat":
      return <ChatTheme {...props} />
    case "kinetic":
      return <KineticTheme {...props} />
    case "vinyl":
      return <VinylTheme {...props} />
  }
}
