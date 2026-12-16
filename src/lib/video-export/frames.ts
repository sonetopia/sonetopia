import { activeLineIndex, type LyricLine } from "@/lib/lyrics"
import { wrapText } from "@/lib/video-export/range"

// 9:16. Larger (1080×1920) takes noticeably longer to encode.
export const FRAME_WIDTH = 720
export const FRAME_HEIGHT = 1280

export const EXPORT_THEMES = [
  { id: "winning-son", label: "Are ya winning son?" },
  { id: "vinyl", label: "Vinyl Liner" },
] as const

export type ExportThemeId = (typeof EXPORT_THEMES)[number]["id"]

export type FrameAssets = {
  art: HTMLImageElement | null
  logo: HTMLImageElement | null
  cover: HTMLImageElement | null
}

export type FrameInput = {
  theme: ExportThemeId
  lines: LyricLine[]
  /** Seconds into the song. */
  time: number
  title: string
  artist: string
  assets: FrameAssets
}

const DOODLE = '"Shantell Sans", "Segoe Print", cursive'
const SANS = '"Geist Variable", system-ui, sans-serif'
const INK = "#0d0d0f"

/** Canvas draws with a fallback font unless the face has been loaded first. */
export async function loadFrameFonts() {
  await Promise.all(
    [`800 34px ${DOODLE}`, `600 56px ${SANS}`, `500 30px ${SANS}`].map((font) =>
      document.fonts.load(font).catch(() => [])
    )
  )
}

export function drawFrame(ctx: CanvasRenderingContext2D, input: FrameInput) {
  ctx.save()
  ctx.textBaseline = "middle"
  ctx.textAlign = "center"
  if (input.theme === "winning-son") drawWinningSon(ctx, input)
  else drawVinyl(ctx, input)
  drawBrand(ctx, input)
  ctx.restore()
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text
  let out = text
  while (out && ctx.measureText(`${out}…`).width > maxWidth) out = out.slice(0, -1)
  return `${out.trimEnd()}…`
}

function drawLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  centerY: number,
  lineHeight: number
) {
  const first = centerY - ((lines.length - 1) * lineHeight) / 2
  lines.forEach((line, i) => ctx.fillText(line, FRAME_WIDTH / 2, first + i * lineHeight))
}

/** Small Sonetopia frame at the bottom: logo, name and what is playing. */
function drawBrand(ctx: CanvasRenderingContext2D, { title, artist, assets }: FrameInput) {
  const x = 40
  const y = 1150
  const width = FRAME_WIDTH - 80
  ctx.fillStyle = "#fffaf7"
  ctx.beginPath()
  ctx.roundRect(x, y, width, 96, 28)
  ctx.fill()
  if (assets.logo) ctx.drawImage(assets.logo, x + 22, y + 22, 52, 52)
  ctx.textAlign = "left"
  ctx.fillStyle = "#2d241f"
  ctx.font = `600 26px ${SANS}`
  ctx.fillText(ellipsize(ctx, title, width - 130), x + 94, y + 34)
  ctx.fillStyle = "#75665c"
  ctx.font = `500 21px ${SANS}`
  ctx.fillText(ellipsize(ctx, `${artist || "Unknown artist"} · Sonetopia`, width - 130), x + 94, y + 66)
  ctx.textAlign = "center"
}

function drawWinningSon(ctx: CanvasRenderingContext2D, { lines, time, assets }: FrameInput) {
  ctx.fillStyle = "#726B73"
  ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT)
  if (assets.art) ctx.drawImage(assets.art, 0, 0, FRAME_WIDTH, FRAME_HEIGHT)

  ctx.save()
  ctx.translate(FRAME_WIDTH * 0.74, FRAME_HEIGHT * 0.105)
  ctx.rotate(-0.035)
  ctx.fillStyle = INK
  ctx.font = `800 26px ${DOODLE}`
  ctx.fillText("Are ya winning, son?", 0, 0)
  ctx.restore()

  const active = activeLineIndex(lines, time)
  const text = active >= 0 ? lines[active].text.trim() : ""
  if (!text) return

  ctx.font = `800 36px ${DOODLE}`
  const wrapped = wrapText((t) => ctx.measureText(t).width, text.toUpperCase(), 560, 3)
  const width = Math.max(...wrapped.map((line) => ctx.measureText(line).width)) + 60
  const height = wrapped.length * 46 + 30
  // the same little "pop" the on-screen note has when a line arrives
  const enter = Math.min(1, Math.max(0, (time - lines[active].time) / 0.18))

  ctx.save()
  ctx.translate(FRAME_WIDTH / 2, FRAME_HEIGHT * 0.565)
  ctx.rotate(-0.018)
  ctx.scale(0.92 + 0.08 * enter, 0.92 + 0.08 * enter)
  ctx.fillStyle = INK
  ctx.beginPath()
  ctx.roundRect(-width / 2 + 6, -height / 2 + 6, width, height, 14)
  ctx.fill()
  ctx.fillStyle = "#ece6d6"
  ctx.strokeStyle = INK
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.roundRect(-width / 2, -height / 2, width, height, 14)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = INK
  ctx.translate(-FRAME_WIDTH / 2, 0)
  drawLines(ctx, wrapped, 0, 46)
  ctx.restore()
}

function drawVinyl(ctx: CanvasRenderingContext2D, { lines, time, artist, assets }: FrameInput) {
  const cx = FRAME_WIDTH / 2
  const cy = 390
  ctx.fillStyle = "#fffaf7"
  ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT)

  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(time * 1.2)
  ctx.fillStyle = "#151517"
  ctx.beginPath()
  ctx.arc(0, 0, 260, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = "#29292d"
  ctx.lineWidth = 1.5
  for (let r = 130; r < 252; r += 9) {
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  // one highlight so the rotation is visible
  ctx.strokeStyle = "rgba(255,255,255,0.14)"
  ctx.lineWidth = 110
  ctx.beginPath()
  ctx.arc(0, 0, 192, -0.3, 0.25)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, 0, 112, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = "#c2621d"
  ctx.fillRect(-112, -112, 224, 224)
  const cover = assets.cover
  if (cover) {
    const side = Math.min(cover.naturalWidth, cover.naturalHeight)
    ctx.drawImage(
      cover,
      (cover.naturalWidth - side) / 2,
      (cover.naturalHeight - side) / 2,
      side,
      side,
      -112,
      -112,
      224,
      224
    )
  }
  ctx.fillStyle = "#fffaf7"
  ctx.beginPath()
  ctx.arc(0, 0, 10, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  const active = activeLineIndex(lines, time)
  const textAt = (index: number) => lines[index]?.text.trim() ?? ""
  const measure = (t: string) => ctx.measureText(t).width

  ctx.fillStyle = "#c2621d"
  ctx.font = `600 22px ${SANS}`
  ctx.fillText(ellipsize(ctx, (artist || "Side A").toUpperCase(), 600), cx, 720)

  ctx.fillStyle = "rgba(45,36,31,0.35)"
  ctx.font = `500 30px ${SANS}`
  ctx.fillText(ellipsize(ctx, textAt(active - 1), 620), cx, 790)

  const rise = active >= 0 ? Math.min(1, Math.max(0, (time - lines[active].time) / 0.25)) : 1
  ctx.globalAlpha = 0.3 + 0.7 * rise
  ctx.fillStyle = "#2d241f"
  ctx.font = `600 54px ${SANS}`
  drawLines(ctx, wrapText(measure, textAt(active) || "♪", 620, 3), 920 + 14 * (1 - rise), 66)
  ctx.globalAlpha = 1

  ctx.fillStyle = "rgba(45,36,31,0.3)"
  ctx.font = `500 30px ${SANS}`
  ctx.fillText(ellipsize(ctx, textAt(active + 1), 620), cx, 1070)
}
