import { lineProgressAt } from "@/lib/animated-lyrics"
import { activeLineIndex, type LyricLine } from "@/lib/lyrics"
import {
  SANS,
  clock,
  drawLogo,
  ellipsize,
  type FrameInput,
  type Grid,
} from "@/lib/video-export/frame-kit"
import { wrapText } from "@/lib/video-export/range"

type Side = "left" | "right"

const sidesCache = new WeakMap<LyricLine[], Side[]>()

/** Who "says" each line: the sender changes after a pause or three lines in a row. */
function sidesFor(lines: LyricLine[]) {
  const cached = sidesCache.get(lines)
  if (cached) return cached
  const sides: Side[] = []
  let side: Side = "left"
  let streak = 0
  for (let i = 0; i < lines.length; i++) {
    const gap = i > 0 ? lines[i].time - lines[i - 1].time : 0
    if (i > 0 && (gap > 4.5 || streak >= 3)) {
      side = side === "left" ? "right" : "left"
      streak = 0
    }
    sides.push(side)
    if (lines[i].text.trim()) streak += 1
  }
  sidesCache.set(lines, sides)
  return sides
}

/** The chat theme's colours, matching the app's light and dark palettes. */
const LIGHT = {
  desk: "#efe6de",
  bg: "#fffaf7",
  bar: "#f7efe8",
  ink: "#2d241f",
  muted: "#f1ebe5",
  subtle: "#75665c",
  faint: "#9b8d83",
  line: "rgba(45,36,31,0.1)",
  dots: "rgba(117,102,92,0.75)",
  composer: "#ffffff",
  composerLine: "rgba(45,36,31,0.18)",
  primary: "#c2621d",
  onPrimary: "#ffffff",
}
const DARK: typeof LIGHT = {
  desk: "#18120f",
  bg: "#241c17",
  bar: "#2c231d",
  ink: "#f5f1ea",
  muted: "#332922",
  subtle: "#ada397",
  faint: "#ada397",
  line: "rgba(255,255,255,0.12)",
  dots: "rgba(173,163,151,0.75)",
  composer: "#18120f",
  composerLine: "rgba(255,255,255,0.12)",
  primary: "#f49752",
  onPrimary: "#26160e",
}
/** Where the panel starts. */
const BAR_TOP = 192
/** The message list starts right under the header divider, like the live view. */
const LIST_TOP = 394

/** `#rrggbb` at a given alpha, so gradients fade without a grey fringe. */
function withAlpha(hex: string, alpha: number) {
  const n = Number.parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

/** A direct-message thread: the lyrics arrive as bubbles, the other side types in between. */
export function drawChat(
  ctx: CanvasRenderingContext2D,
  { lines, time, duration, title, artist, dark, assets }: FrameInput,
  grid: Grid
) {
  const c = dark ? DARK : LIGHT
  // a phone is all conversation; a desktop shows it as a window on a desk
  const width = grid.wide ? 860 : grid.width
  const composerTop = grid.wide ? BAR_TOP + (grid.bottom - grid.top) - 72 : 940
  const listBottom = composerTop - 72
  ctx.fillStyle = grid.wide ? c.desk : c.bg
  ctx.fillRect(0, 0, grid.width, grid.height)
  ctx.save()
  if (grid.wide) {
    ctx.translate((grid.width - width) / 2, grid.top - BAR_TOP)
    ctx.beginPath()
    ctx.roundRect(0, BAR_TOP, width, grid.bottom - grid.top, 24)
    ctx.fillStyle = c.bg
    ctx.fill()
    ctx.strokeStyle = c.line
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.clip()
  }

  const sides = sidesFor(lines)
  const active = activeLineIndex(lines, time)
  const progress = lineProgressAt(lines, active, time, duration)
  const nextText = lines[active + 1]?.text.trim() ?? ""
  const currentEmpty = active < 0 || !lines[active]?.text.trim()
  const typingStart = currentEmpty ? 0 : 0.6
  const typingSide = nextText && progress >= typingStart ? sides[active + 1] : null
  const draftRatio = typingSide === "right" ? (progress - typingStart) / (1 - typingStart) : 0
  const draft =
    typingSide === "right" ? nextText.slice(0, Math.ceil(nextText.length * draftRatio)) : ""

  // app bar: the brand sits in the panel above the conversation
  ctx.fillStyle = c.bar
  ctx.fillRect(0, BAR_TOP, width, 88)
  ctx.fillStyle = c.line
  ctx.fillRect(0, BAR_TOP + 88, width, 2)
  drawLogo(ctx, assets.logo, 34, BAR_TOP + 18, 52)
  ctx.textAlign = "left"
  ctx.fillStyle = c.ink
  ctx.font = `700 31px ${SANS}`
  ctx.fillText("Sonetopia", 98, BAR_TOP + 45)
  ctx.textAlign = "right"
  ctx.fillStyle = c.faint
  ctx.font = `500 22px ${SANS}`
  ctx.fillText("Messages", width - 34, BAR_TOP + 45)

  // header
  ctx.textAlign = "left"
  ctx.save()
  ctx.beginPath()
  ctx.arc(80, 336, 28, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = c.muted
  ctx.fillRect(52, 308, 56, 56)
  if (assets.cover) {
    const { naturalWidth: w, naturalHeight: h } = assets.cover
    const side = Math.min(w, h)
    ctx.drawImage(assets.cover, (w - side) / 2, (h - side) / 2, side, side, 52, 308, 56, 56)
  } else {
    ctx.fillStyle = c.subtle
    ctx.font = `600 26px ${SANS}`
    ctx.textAlign = "center"
    ctx.fillText(artist.trim().charAt(0).toUpperCase() || "♪", 80, 337)
    ctx.textAlign = "left"
  }
  ctx.restore()
  ctx.fillStyle = "#10b981"
  ctx.strokeStyle = c.bg
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(102, 358, 8, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = c.ink
  ctx.font = `600 27px ${SANS}`
  ctx.fillText(ellipsize(ctx, artist || "Unknown artist", 520), 128, 326)
  ctx.font = `500 21px ${SANS}`
  ctx.fillStyle = typingSide === "left" ? c.primary : c.subtle
  ctx.fillText(typingSide === "left" ? "typing…" : "online", 128, 356)
  ctx.fillStyle = c.line
  ctx.fillRect(0, 392, width, 2)

  // bubbles, newest at the bottom; older ones scroll up beneath the floating date chip
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, LIST_TOP, width, listBottom - LIST_TOP + 52)
  ctx.clip()
  ctx.font = `500 28px ${SANS}`
  const shown: number[] = []
  for (let i = active; i >= 0 && i > active - 14; i--) if (lines[i].text.trim()) shown.unshift(i)

  let y = listBottom
  const entered = active >= 0 ? Math.min(1, (time - lines[active].time) / 0.18) : 1
  for (let k = shown.length - 1; k >= 0; k--) {
    const index = shown[k]
    const side = sides[index]
    const mine = side === "right"
    const first = sides[shown[k - 1]] !== side
    const last = sides[shown[k + 1]] !== side
    const wrapped = wrapText((t) => ctx.measureText(t).width, lines[index].text.trim(), grid.wide ? 600 : 470, 6)
    const bubble = Math.max(...wrapped.map((t) => ctx.measureText(t).width)) + 44
    const height = wrapped.length * 36 + 24
    const x = mine ? width - 36 - bubble : 36
    const label = last ? 28 : 0
    const top = y - label - height

    ctx.globalAlpha = index === active ? 0.35 + 0.65 * entered : 1
    const corners: [number, number, number, number] = [30, 30, 30, 30]
    if (mine) {
      if (!first) corners[1] = 8
      if (!last) corners[2] = 8
    } else {
      if (!first) corners[0] = 8
      if (!last) corners[3] = 8
    }
    ctx.fillStyle = mine ? c.primary : c.muted
    ctx.beginPath()
    ctx.roundRect(x, top, bubble, height, corners)
    ctx.fill()
    ctx.fillStyle = mine ? c.onPrimary : c.ink
    ctx.textAlign = "left"
    wrapped.forEach((t, row) => ctx.fillText(t, x + 22, top + 12 + 18 + row * 36))
    if (last) {
      ctx.fillStyle = c.subtle
      ctx.font = `500 19px ${SANS}`
      ctx.textAlign = mine ? "right" : "left"
      const read = mine && index !== active ? " · Read" : ""
      ctx.fillText(`${clock(lines[index].time)}${read}`, mine ? x + bubble - 4 : x + 4, y - 11)
      ctx.font = `500 28px ${SANS}`
    }
    ctx.globalAlpha = 1
    y = top - (first ? 18 : 5)
    if (y < LIST_TOP - 120) break
  }
  ctx.restore()

  // Older bubbles fade out under the date label (same mask as the live view)
  const fade = ctx.createLinearGradient(0, LIST_TOP + 22, 0, LIST_TOP + 86)
  fade.addColorStop(0, withAlpha(c.bg, 1))
  fade.addColorStop(1, withAlpha(c.bg, 0))
  ctx.fillStyle = fade
  ctx.fillRect(0, LIST_TOP, width, 86)

  // date chip: floats over the messages
  ctx.font = `500 20px ${SANS}`
  const chip = ellipsize(ctx, `Today · ${title}`, 500)
  const chipWidth = ctx.measureText(chip).width + 36
  ctx.fillStyle = c.muted
  ctx.beginPath()
  ctx.roundRect((width - chipWidth) / 2, 404, chipWidth, 32, 16)
  ctx.fill()
  ctx.fillStyle = c.subtle
  ctx.textAlign = "center"
  ctx.fillText(chip, width / 2, 421)

  // typing bubble
  if (typingSide === "left" || (active < 0 && !typingSide)) {
    ctx.fillStyle = c.muted
    ctx.beginPath()
    ctx.roundRect(36, listBottom + 8, 96, 46, 24)
    ctx.fill()
    ctx.fillStyle = c.dots
    for (let i = 0; i < 3; i++) {
      const bounce = Math.max(0, Math.sin(time * 9 - i * 0.9)) * 6
      ctx.beginPath()
      ctx.arc(66 + i * 18, listBottom + 31 - bounce, 5, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // composer
  const field = width - 32 - 32 - 68
  const composerY = composerTop + 29
  ctx.fillStyle = c.composer
  ctx.strokeStyle = c.composerLine
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(32, composerTop, field, 56, 28)
  ctx.fill()
  ctx.stroke()
  ctx.textAlign = "left"
  ctx.font = `500 24px ${SANS}`
  const caret = Math.floor(time * 2) % 2 === 0 ? "|" : ""
  ctx.fillStyle = draft ? c.ink : c.faint
  const composer = draft ? `${draft}${caret}` : `Message ${artist || "…"}…`
  ctx.save()
  ctx.beginPath()
  ctx.rect(32, composerTop, field, 56)
  ctx.clip()
  // a long draft scrolls so the end being typed stays visible
  const overflow = Math.max(0, ctx.measureText(composer).width - (field - 44))
  ctx.fillText(composer, 54 - overflow, composerY)
  ctx.restore()
  ctx.fillStyle = draft ? c.primary : c.muted
  ctx.beginPath()
  ctx.arc(width - 32 - 28, composerY - 1, 28, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = draft ? c.onPrimary : c.subtle
  ctx.textAlign = "center"
  ctx.font = `600 28px ${SANS}`
  ctx.fillText("↑", width - 32 - 28, composerY)
  ctx.restore()
}
