import { lineProgressAt } from "@/lib/animated-lyrics"
import { activeLineIndex } from "@/lib/lyrics"
import {
  FRAME_HEIGHT,
  FRAME_WIDTH,
  SANS,
  blurredCover,
  drawLogo,
  ellipsize,
  setTracking,
  layoutWords,
  type FrameInput,
} from "@/lib/video-export/frame-kit"

/** Blurred cover with the line lighting up word by word. */
export function drawKinetic(
  ctx: CanvasRenderingContext2D,
  { lines, time, duration, title, artist, assets }: FrameInput
) {
  ctx.fillStyle = "#110e14"
  ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT)

  if (assets.cover) {
    ctx.globalAlpha = 0.6
    ctx.imageSmoothingQuality = "high"
    ctx.drawImage(blurredCover(assets.cover), -110, -200, FRAME_WIDTH + 220, FRAME_HEIGHT + 400)
    ctx.globalAlpha = 1
  } else {
    const warm = ctx.createRadialGradient(180, 380, 0, 180, 380, 560)
    warm.addColorStop(0, "rgba(124,45,18,0.9)")
    warm.addColorStop(1, "rgba(124,45,18,0)")
    ctx.fillStyle = warm
    ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT)
    const cool = ctx.createRadialGradient(570, 900, 0, 570, 900, 560)
    cool.addColorStop(0, "rgba(49,46,129,0.9)")
    cool.addColorStop(1, "rgba(49,46,129,0)")
    ctx.fillStyle = cool
    ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT)
  }
  const shade = ctx.createLinearGradient(0, 0, 0, FRAME_HEIGHT)
  shade.addColorStop(0, "rgba(0,0,0,0.35)")
  shade.addColorStop(0.5, "rgba(0,0,0,0.45)")
  shade.addColorStop(1, "rgba(0,0,0,0.7)")
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT)

  const active = activeLineIndex(lines, time)
  const textAt = (index: number) => lines[index]?.text.trim() ?? ""
  const current = active >= 0 ? textAt(active) : ""
  const words = current ? current.split(/\s+/) : []
  // every word is lit by 80% of the line, so trailing silence does not leave words dim
  const reveal = Math.min(1, lineProgressAt(lines, active, time, duration) / 0.8)
  const lit = words.length ? Math.min(words.length - 1, Math.floor(reveal * words.length)) : -1

  let size = 66
  let rows: number[][] = []
  const measure = (text: string) => ctx.measureText(text).width
  for (; size >= 44; size -= 6) {
    ctx.font = `800 ${size}px ${SANS}`
    rows = layoutWords(measure, words, 620)
    if (rows.length <= 4) break
  }
  const lineHeight = size * 1.22
  const centerY = 650
  const first = centerY - ((rows.length - 1) * lineHeight) / 2

  ctx.textAlign = "left"
  rows.forEach((row, rowIndex) => {
    const gap = measure(" ")
    const total = row.reduce((sum, i) => sum + measure(words[i]), 0) + gap * (row.length - 1)
    let x = (FRAME_WIDTH - total) / 2
    row.forEach((wordIndex) => {
      const on = wordIndex <= lit
      ctx.fillStyle = on ? "#ffffff" : "rgba(255,255,255,0.4)"
      ctx.shadowColor = on ? "rgba(255,255,255,0.28)" : "transparent"
      ctx.shadowBlur = on ? 18 : 0
      ctx.fillText(words[wordIndex], x, first + rowIndex * lineHeight)
      x += measure(words[wordIndex]) + gap
    })
  })
  ctx.shadowBlur = 0
  ctx.textAlign = "center"

  if (!words.length) {
    ctx.fillStyle = "rgba(255,255,255,0.5)"
    ctx.font = `800 66px ${SANS}`
    ctx.fillText("♪", FRAME_WIDTH / 2, centerY)
  }

  // brand across the top, what is playing along the bottom
  ctx.save()
  ctx.font = `600 22px ${SANS}`
  setTracking(ctx, 6)
  const name = "SONETOPIA"
  const nameWidth = ctx.measureText(name).width
  const startX = (FRAME_WIDTH - (46 + 14 + nameWidth)) / 2
  drawLogo(ctx, assets.logo, startX, 214, 46, "#ffffff")
  ctx.textAlign = "left"
  ctx.fillStyle = "rgba(255,255,255,0.8)"
  ctx.fillText(name, startX + 60, 238)
  ctx.restore()
  ctx.font = `500 22px ${SANS}`
  ctx.fillStyle = "rgba(255,255,255,0.45)"
  ctx.fillText(ellipsize(ctx, `${title} · ${artist || "Unknown artist"}`, 600), FRAME_WIDTH / 2, 1000)

  const top = first - lineHeight / 2
  const bottom = first + (rows.length - 0.5) * lineHeight
  ctx.font = `600 32px ${SANS}`
  ctx.fillStyle = "rgba(255,255,255,0.35)"
  ctx.fillText(ellipsize(ctx, textAt(active - 1), 620), FRAME_WIDTH / 2, Math.max(340, top - 56))
  ctx.font = `500 29px ${SANS}`
  ctx.fillStyle = "rgba(255,255,255,0.3)"
  const next = active >= 0 ? textAt(active + 1) : ""
  ctx.fillText(ellipsize(ctx, next, 620), FRAME_WIDTH / 2, Math.min(990, bottom + 56))
}
