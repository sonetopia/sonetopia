import { ANIMATED_THEMES, type AnimatedThemeId } from "@/lib/animated-lyrics"
import { loadCinematicFonts } from "@/lib/cinematic/paint"
import { ENDING_SECONDS, type Clip } from "@/lib/cinematic/scene"
import { loadFusionFonts } from "@/lib/fusion/paint"
import { PAINTING } from "@/lib/winning-son-painting"
import { activeLineIndex } from "@/lib/lyrics"
import {
  DOODLE,
  GRIDS,
  MONO,
  SANS,
  VT,
  drawLines,
  drawLogo,
  setTracking,
  ellipsize,
  type FrameInput,
  type Grid,
} from "@/lib/video-export/frame-kit"
import { drawChat } from "@/lib/video-export/theme-chat"
import { cinematicEnd, drawCinematic, releaseCinematic } from "@/lib/video-export/theme-cinematic"
import { drawCode } from "@/lib/video-export/theme-code"
import { drawDistorted } from "@/lib/video-export/theme-distorted"
import { drawFusion, releaseFusion } from "@/lib/video-export/theme-fusion"
import { drawKinetic } from "@/lib/video-export/theme-kinetic"
import { wrapText } from "@/lib/video-export/range"

export { GRIDS, RESOLUTIONS, sizeOf } from "@/lib/video-export/frame-kit"
export type { FrameAssets, FrameInput, Ratio, ResolutionId } from "@/lib/video-export/frame-kit"

export const EXPORT_THEMES = ANIMATED_THEMES.map(({ id, label }) => ({ id, label }))
export type ExportThemeId = AnimatedThemeId

/**
 * The themes with the logo laid over the picture, which can be left out. In the others the name is
 * part of the scene itself: the painting on the wall, the title of a window.
 */
export const hasWatermark = (theme: ExportThemeId) => theme === "fusion" || theme === "cinematic"

/** Gives the memory back that drawing took. */
export function releaseFrames() {
  releaseCinematic()
  releaseFusion()
}

const ART_DROP = 80
/** The tall drawing in a wide video: smaller, and without the empty wall above and floor below. */
const WIDE_ART = { scale: 0.7, top: 135 }
const INK = "#0d0d0f"

/**
 * Canvas draws with a fallback font unless the face has been loaded first. `text` is what the
 * video will show.
 */
export async function loadFrameFonts(text: string, theme: AnimatedThemeId) {
  await Promise.all([
    loadCinematicFonts(text),
    theme === "fusion" ? loadFusionFonts(text) : null,
    ...[
      `800 34px ${DOODLE}`,
      `600 56px ${SANS}`,
      `500 30px ${SANS}`,
      `800 60px ${SANS}`,
      `500 22px ${MONO}`,
      `700 14px ${MONO}`,
      `400 34px ${VT}`,
    ].map((font) => document.fonts.load(font).catch(() => [])),
  ])
}

/** With less of the song than this left, the music is allowed to end by itself. */
const LAST_SECOND = 1

/**
 * When the video of a clip is over, in seconds into the song, and over how many seconds before that
 * the music fades out. Cinematic code closes every video with its terminal, which can take longer
 * than the clip; the other themes stop where the clip does.
 */
export function closingOf({
  theme,
  clip,
  ...song
}: Pick<FrameInput, "theme" | "lines" | "title" | "artist" | "duration"> & {
  clip: Clip
  cover: HTMLImageElement | null
}) {
  if (theme !== "cinematic") return { end: clip.end, fade: 0 }
  return {
    end: cinematicEnd({ ...song, clip }),
    fade: clip.end < song.duration - LAST_SECOND ? ENDING_SECONDS : 0,
  }
}

/** Draws on the grid of the ratio, scaled to whatever size the canvas is. */
export function drawFrame(ctx: CanvasRenderingContext2D, input: FrameInput) {
  const grid = GRIDS[input.ratio]
  ctx.save()
  ctx.scale(ctx.canvas.width / grid.width, ctx.canvas.height / grid.height)
  ctx.imageSmoothingQuality = "high"
  ctx.textBaseline = "middle"
  ctx.textAlign = "center"
  switch (input.theme) {
    case "winning-son":
      drawWinningSon(ctx, input, grid)
      break
    case "code":
      drawCode(ctx, input, grid)
      break
    case "cinematic":
      drawCinematic(ctx, input, grid)
      break
    case "fusion":
      drawFusion(ctx, input, grid)
      break
    case "distorted":
      drawDistorted(ctx, input, grid)
      break
    case "chat":
      drawChat(ctx, input, grid)
      break
    case "kinetic":
      drawKinetic(ctx, input, grid)
      break
    case "vinyl":
      drawVinyl(ctx, input, grid)
      break
  }
  ctx.restore()
}

/** The logo as a hand-drawn painting on the wall, with the same strokes as the on-screen theme. */
function drawPainting(ctx: CanvasRenderingContext2D) {
  const scale = 1.76
  ctx.save()
  ctx.translate(512, 310)
  ctx.scale(scale, scale)
  ctx.lineJoin = "round"
  ctx.lineCap = "round"
  ctx.strokeStyle = INK
  for (const stroke of PAINTING.strokes) {
    ctx.lineWidth = stroke.width
    ctx.stroke(new Path2D(stroke.d))
  }
  ctx.restore()
}

/** The room goes on past the picture: its floor lines, drawn on to the edges of a wide video. */
function drawRoom(ctx: CanvasRenderingContext2D) {
  ctx.strokeStyle = INK
  ctx.lineWidth = 8
  ctx.lineCap = "round"
  ctx.beginPath()
  ctx.moveTo(3, 652)
  ctx.quadraticCurveTo(-260, 676, -560, 716)
  ctx.moveTo(717, 881)
  ctx.quadraticCurveTo(900, 1010, 1100, 1168)
  ctx.stroke()
}

function drawWinningSon(ctx: CanvasRenderingContext2D, { lines, time, assets }: FrameInput, grid: Grid) {
  // the drawing is a tall one, whatever the video is
  const page = GRIDS["9:16"]
  ctx.fillStyle = "#726B73"
  ctx.fillRect(0, 0, grid.width, grid.height)
  ctx.save()
  if (grid.wide) {
    const { scale, top } = WIDE_ART
    ctx.translate((grid.width - page.width * scale) / 2, -top * scale)
    ctx.scale(scale, scale)
    drawRoom(ctx)
  }
  if (assets.art) {
    const { naturalWidth: w, naturalHeight: h } = assets.art
    // The drawing sits lower so the brand card fits above the figure. The strip left empty at
    // the top is the picture's own first row, stretched, which keeps the wall line going.
    const drop = ART_DROP
    ctx.drawImage(assets.art, 0, 0, w, 1, 0, 0, page.width, drop)
    ctx.drawImage(assets.art, 0, 0, w, h * (1 - drop / page.height), 0, drop, page.width, page.height - drop)
  }

  drawPainting(ctx)

  ctx.save()
  ctx.translate(page.width * 0.74, 212)
  ctx.rotate(-0.035)
  ctx.fillStyle = INK
  ctx.font = `800 26px ${DOODLE}`
  ctx.fillText("Are ya winning, son?", 0, 0)
  ctx.restore()
  ctx.restore()

  const active = activeLineIndex(lines, time)
  const text = active >= 0 ? lines[active].text.trim() : ""
  if (!text) return

  ctx.font = `800 36px ${DOODLE}`
  const wrapped = wrapText((t) => ctx.measureText(t).width, text.toUpperCase(), grid.wide ? 760 : 560, 3)
  const width = Math.max(...wrapped.map((line) => ctx.measureText(line).width)) + 60
  const height = wrapped.length * 46 + 30
  // the same little "pop" the on-screen note has when a line arrives
  const enter = Math.min(1, Math.max(0, (time - lines[active].time) / 0.18))

  ctx.save()
  // on the floor between the two
  ctx.translate(grid.width / 2, grid.wide ? 436 : grid.height * 0.565)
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
  drawLines(ctx, wrapped, 0, 0, 46)
  ctx.restore()
}

function drawVinyl(
  ctx: CanvasRenderingContext2D,
  { lines, time, artist, dark, assets }: FrameInput,
  grid: Grid
) {
  // Follows the app's light/dark colours.
  const bg = dark ? "#18120f" : "#fffaf7"
  const primary = dark ? "#f49752" : "#c2621d"
  const subtle = dark ? "#ada397" : "#75665c"
  const inkA = (alpha: number) =>
    dark ? `rgba(245,241,234,${alpha})` : `rgba(45,36,31,${alpha})`
  // Tall: the record above the words, which end above the bottom safe line. Wide: beside them.
  const at = grid.wide
    ? { x: 300, y: 360, scale: 0.8, words: 580, reach: 620, sleeve: 180, before: 244, now: 368, after: 500 }
    : { x: 360, y: 470, scale: 0.7, words: 360, reach: 620, sleeve: 705, before: 752, now: 880, after: 985 }
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, grid.width, grid.height)

  ctx.save()
  ctx.translate(at.x, at.y)
  ctx.scale(at.scale, at.scale)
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
  if (cover) {
    ctx.fillStyle = bg
    ctx.beginPath()
    ctx.arc(0, 0, 10, 0, Math.PI * 2)
    ctx.fill()
  } else {
    // no cover: the label carries the logo and turns with the record
    drawLogo(ctx, assets.logo, -64, -64, 128, "#fffaf7")
  }
  ctx.restore()

  const active = activeLineIndex(lines, time)
  const textAt = (index: number) => lines[index]?.text.trim() ?? ""
  const measure = (t: string) => ctx.measureText(t).width

  // the sleeve line: brand, a rule, then the artist
  ctx.save()
  ctx.font = `600 22px ${SANS}`
  setTracking(ctx, 3)
  const brand = "SONETOPIA"
  const brandWidth = ctx.measureText(brand).width
  const artistText = ellipsize(ctx, (artist || "").toUpperCase(), 600 - brandWidth - 90)
  const artistWidth = artist ? ctx.measureText(artistText).width : 0
  const rule = artist ? 44 : 0
  const total = 28 + 10 + brandWidth + rule + artistWidth
  let lineX = grid.wide ? at.words : at.words - total / 2
  drawLogo(ctx, assets.logo, lineX, at.sleeve - 14, 28)
  ctx.textAlign = "left"
  ctx.fillStyle = primary
  ctx.fillText(brand, (lineX += 38), at.sleeve)
  if (artist) {
    lineX += brandWidth + 12
    ctx.fillStyle = inkA(0.25)
    ctx.fillRect(lineX, at.sleeve - 1, 24, 2)
    ctx.fillStyle = subtle
    ctx.fillText(artistText, lineX + 36, at.sleeve)
  }
  ctx.restore()

  ctx.textAlign = grid.wide ? "left" : "center"
  ctx.fillStyle = inkA(0.35)
  ctx.font = `500 30px ${SANS}`
  ctx.fillText(ellipsize(ctx, textAt(active - 1), at.reach), at.words, at.before)

  const rise = active >= 0 ? Math.min(1, Math.max(0, (time - lines[active].time) / 0.25)) : 1
  ctx.globalAlpha = 0.3 + 0.7 * rise
  ctx.fillStyle = inkA(1)
  ctx.font = `600 50px ${SANS}`
  const now = wrapText(measure, textAt(active) || "♪", at.reach, 3)
  drawLines(ctx, now, at.words, at.now + 14 * (1 - rise), 60)
  ctx.globalAlpha = 1

  ctx.fillStyle = inkA(0.3)
  ctx.font = `500 30px ${SANS}`
  ctx.fillText(ellipsize(ctx, textAt(active + 1), at.reach), at.words, at.after)
}
