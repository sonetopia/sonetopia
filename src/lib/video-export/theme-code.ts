import {
  buildCodeDocument,
  codeRowForLine,
  lineProgressAt,
  toCodeFilename,
  type CodeRow,
  type CodeTokenKind,
} from "@/lib/animated-lyrics"
import { activeLineIndex, type LyricLine } from "@/lib/lyrics"
import {
  MONO,
  drawLogo,
  ellipsize,
  type FrameInput,
  type Grid,
} from "@/lib/video-export/frame-kit"

const COLOR: Record<CodeTokenKind, string> = {
  keyword: "#bb9af7",
  control: "#f7768e",
  fn: "#7aa2f7",
  string: "#9ece6a",
  number: "#ff9e64",
  type: "#2ac3de",
  property: "#73daca",
  operator: "#89ddff",
  punct: "#a9b1d6",
  comment: "#565f89",
  ident: "#c0caf5",
  constant: "#e0af68",
}
const ITALIC = new Set<CodeTokenKind>(["control", "comment", "constant"])

type Glyph = { ch: string; kind: CodeTokenKind }
type Visual = { row: number; first: boolean; glyphs: Glyph[] }

const documents = new WeakMap<LyricLine[], { key: string; rows: CodeRow[] }>()

/** The whole file is built once per song; only the typed part changes from frame to frame. */
function documentFor(lines: LyricLine[], title: string, artist: string, duration: number) {
  const key = `${title}\n${artist}\n${duration}`
  const cached = documents.get(lines)
  if (cached?.key === key) return cached.rows
  const rows = buildCodeDocument(lines, { title, artist, duration })
  documents.set(lines, { key, rows })
  return rows
}

function glyphsOf(row: CodeRow, limit = Infinity): Glyph[] {
  const out: Glyph[] = []
  for (const token of row.tokens) {
    for (const ch of token.text) {
      if (out.length >= limit) return out
      out.push({ ch, kind: token.kind })
    }
  }
  return out
}

/** A code editor typing the lyric out as a statement, in the Tokyo Night colours. */
export function drawCode(
  ctx: CanvasRenderingContext2D,
  { lines, time, duration, title, artist, assets }: FrameInput,
  grid: Grid
) {
  ctx.fillStyle = "#0e0e14"
  ctx.fillRect(0, 0, grid.width, grid.height)

  const x = grid.wide ? 96 : 32
  const y = grid.wide ? grid.top : 296
  const width = grid.width - x * 2
  const bottom = grid.wide ? grid.bottom : 1004
  const barHeight = 46
  const tabHeight = 42
  const statusHeight = 40
  ctx.fillStyle = "#1a1b26"
  ctx.beginPath()
  ctx.roundRect(x, y, width, bottom - y, 20)
  ctx.fill()
  ctx.save()
  ctx.clip()

  // title bar and tab
  ctx.fillStyle = "#16161e"
  ctx.fillRect(x, y, width, barHeight + tabHeight)
  ;["#ff5f57", "#febc2e", "#28c840"].forEach((color, i) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x + 28 + i * 24, y + 23, 7, 0, Math.PI * 2)
    ctx.fill()
  })
  const filename = toCodeFilename(title)
  ctx.font = `500 19px ${MONO}`
  ctx.fillStyle = "#565f89"
  // The brand always stays whole; only a very long song title gives way, with an ellipsis.
  const brand = " — Sonetopia"
  const brandWidth = ctx.measureText(brand).width
  const name = ellipsize(ctx, filename, width - 260 - brandWidth)
  const headingWidth = ctx.measureText(name).width + brandWidth
  const headingX = x + (width - (28 + 10 + headingWidth)) / 2
  drawLogo(ctx, assets.logo, headingX, y + 9, 28)
  ctx.textAlign = "left"
  ctx.fillText(name + brand, headingX + 38, y + 24)
  ctx.fillStyle = "#1a1b26"
  ctx.fillRect(x, y + barHeight, 330, tabHeight)
  ctx.fillStyle = "#7aa2f7"
  ctx.fillRect(x, y + barHeight, 330, 3)
  ctx.fillStyle = "#f7df1e"
  ctx.beginPath()
  ctx.roundRect(x + 18, y + barHeight + 12, 30, 20, 3)
  ctx.fill()
  ctx.fillStyle = "#000000"
  ctx.font = `700 14px ${MONO}`
  // Centred on the badge; left-aligned text sat against its right edge.
  ctx.textAlign = "center"
  ctx.fillText("JS", x + 33, y + barHeight + 23)
  ctx.textAlign = "left"
  ctx.fillStyle = "#c0caf5"
  ctx.font = `500 19px ${MONO}`
  ctx.fillText(ellipsize(ctx, filename, 230), x + 60, y + barHeight + 23)

  // what has been typed so far
  const rows = documentFor(lines, title, artist, duration)
  const active = activeLineIndex(lines, time)
  const { row: activeRow, own: typingOwnRow } = codeRowForLine(rows, active)
  const firstLyric = rows.findIndex((row) => row.kind === "lyric")
  const cursorRow = activeRow >= 0 ? activeRow : Math.max(0, firstLyric)
  const progress = lineProgressAt(lines, active, time, duration)
  const total = activeRow >= 0 ? glyphsOf(rows[activeRow]).length : 0
  // A silent line with no row of its own leaves the last written line as it is.
  const typedChars =
    activeRow >= 0
      ? Math.max(1, Math.ceil(total * (typingOwnRow ? Math.min(1, progress / 0.7) : 1)))
      : 0

  ctx.font = `500 22px ${MONO}`
  const charWidth = ctx.measureText("M").width
  const gutter = 70
  const codeLeft = x + gutter + 6
  const codeWidth = width - gutter - 6 - 12
  const lineHeight = 35
  const editorTop = y + barHeight + tabHeight + 14
  const editorHeight = bottom - statusHeight - editorTop - 10
  const capacity = Math.floor(editorHeight / lineHeight)

  // Lines never wrap: a long one runs off the edge and the view follows the caret sideways,
  // the way the on-screen theme does on a phone.
  const rowGlyphs = (index: number) => {
    const row = rows[index]
    const glyphs = index === cursorRow && activeRow >= 0 ? glyphsOf(row, typedChars) : glyphsOf(row)
    return [...Array.from(" ".repeat(row.indent * 2), (ch) => ({ ch, kind: "punct" as const })), ...glyphs]
  }
  const keep = Math.max(4, Math.floor(capacity * 0.74))
  const first = Math.max(0, cursorRow - keep + 1)
  const shown: Visual[] = []
  for (let r = first; r <= cursorRow; r++) shown.push({ row: r, first: true, glyphs: rowGlyphs(r) })

  // keep the caret in view with a margin; a new line slides the view back instead of jumping
  const margin = 24
  const reach = (count: number) => Math.max(0, (count + 1) * charWidth - (codeWidth - margin))
  const typedReach = reach(shown[shown.length - 1]?.glyphs.length ?? 0)
  const previousReach = cursorRow > 0 ? reach(rowGlyphs(cursorRow - 1).length) : 0
  const sinceStart = activeRow >= 0 && typingOwnRow ? time - lines[active].time : 1
  const ease = 1 - Math.pow(1 - Math.min(1, Math.max(0, sinceStart / 0.35)), 3)
  const scrollX = previousReach + (typedReach - previousReach) * ease

  let caretX = codeLeft
  let caretY = editorTop
  shown.forEach((line, i) => {
    const top = editorTop + i * lineHeight
    const isCursor = line.row === cursorRow
    if (isCursor) {
      ctx.fillStyle = "rgba(41,46,66,0.75)"
      ctx.fillRect(x, top, width, lineHeight)
    }
    ctx.fillStyle = "rgba(65,166,181,0.7)"
    ctx.fillRect(x, top, 3, lineHeight)

    // the code scrolls under a fixed gutter
    ctx.save()
    ctx.beginPath()
    ctx.rect(codeLeft - 4, top, codeWidth + 4, lineHeight)
    ctx.clip()
    ctx.textAlign = "left"
    let col = 0
    let run: Glyph[] = []
    const flush = () => {
      if (!run.length) return
      const kind = run[0].kind
      ctx.font = `${ITALIC.has(kind) ? "italic " : ""}500 22px ${MONO}`
      ctx.fillStyle = COLOR[kind]
      ctx.fillText(
        run.map((g) => g.ch).join(""),
        codeLeft - scrollX + (col - run.length) * charWidth,
        top + lineHeight / 2 + 1
      )
      run = []
    }
    for (const glyph of line.glyphs) {
      if (run.length && run[0].kind !== glyph.kind) flush()
      run.push(glyph)
      col += 1
    }
    flush()
    ctx.restore()

    ctx.fillStyle = "#1a1b26"
    ctx.fillRect(x + 3, top, gutter - 3, lineHeight)
    if (isCursor) {
      ctx.fillStyle = "rgba(41,46,66,0.75)"
      ctx.fillRect(x + 3, top, gutter - 3, lineHeight)
    }
    ctx.fillStyle = isCursor ? "#c0caf5" : "#3b4261"
    ctx.font = `500 20px ${MONO}`
    ctx.textAlign = "right"
    ctx.fillText(String(line.row + 1), x + gutter - 6, top + lineHeight / 2 + 1)

    if (isCursor && i === shown.length - 1) {
      caretX = codeLeft - scrollX + col * charWidth
      caretY = top
    }
  })
  if (activeRow >= 0 && Math.floor(time * 2) % 2 === 0) {
    ctx.fillStyle = "#c0caf5"
    ctx.fillRect(caretX + 1, caretY + 6, 3, lineHeight - 12)
  }

  // status bar
  const barTop = bottom - statusHeight
  ctx.fillStyle = "#16161e"
  ctx.fillRect(x, barTop, width, statusHeight)
  ctx.font = `500 18px ${MONO}`
  ctx.textBaseline = "middle"
  ctx.textAlign = "left"
  ctx.fillStyle = "#7aa2f7"
  ctx.fillText("⎇ main", x + 18, barTop + statusHeight / 2)
  ctx.fillStyle = "#565f89"
  ctx.fillText(ellipsize(ctx, `♪ ${artist}`, 220), x + 120, barTop + statusHeight / 2)
  ctx.textAlign = "right"
  ctx.fillStyle = "#7aa2f7"
  ctx.fillText("JavaScript", x + width - 18, barTop + statusHeight / 2)
  ctx.fillStyle = "#565f89"
  const column = (rows[cursorRow]?.indent ?? 0) * 2 + (typedChars || 0) + 1
  ctx.fillText(`Ln ${cursorRow + 1}, Col ${column}`, x + width - 140, barTop + statusHeight / 2)
  ctx.restore()
  ctx.textAlign = "center"
}
