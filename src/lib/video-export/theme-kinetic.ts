import { lineProgressAt } from "@/lib/animated-lyrics"
import { activeLineIndex } from "@/lib/lyrics"
import {
  SANS,
  blurredCover,
  drawLogo,
  ellipsize,
  setTracking,
  layoutWords,
  type FrameInput,
  type Grid,
} from "@/lib/video-export/frame-kit"

/** Blurred cover with the line lighting up word by word. */
export function drawKinetic(
  ctx: CanvasRenderingContext2D,
  { lines, time, duration, title, artist, assets }: FrameInput,
  { width, height, top, bottom, wide }: Grid
) {
  const midX = width / 2
  ctx.fillStyle = "#110e14"
  ctx.fillRect(0, 0, width, height)

  if (assets.cover) {
    ctx.globalAlpha = 0.6
    ctx.imageSmoothingQuality = "high"
    // past the edges, which are the least smooth part
    const [padX, padY] = wide ? [200, 110] : [110, 200]
    ctx.drawImage(blurredCover(assets.cover, wide), -padX, -padY, width + padX * 2, height + padY * 2)
    ctx.globalAlpha = 1
  } else {
    const [warmX, warmY] = wide ? [320, 216] : [180, 380]
    const warm = ctx.createRadialGradient(warmX, warmY, 0, warmX, warmY, 560)
    warm.addColorStop(0, "rgba(124,45,18,0.9)")
    warm.addColorStop(1, "rgba(124,45,18,0)")
    ctx.fillStyle = warm
    ctx.fillRect(0, 0, width, height)
    const [coolX, coolY] = wide ? [1000, 504] : [570, 900]
    const cool = ctx.createRadialGradient(coolX, coolY, 0, coolX, coolY, 560)
    cool.addColorStop(0, "rgba(49,46,129,0.9)")
    cool.addColorStop(1, "rgba(49,46,129,0)")
    ctx.fillStyle = cool
    ctx.fillRect(0, 0, width, height)
  }
  const shade = ctx.createLinearGradient(0, 0, 0, height)
  shade.addColorStop(0, "rgba(0,0,0,0.35)")
  shade.addColorStop(0.5, "rgba(0,0,0,0.45)")
  shade.addColorStop(1, "rgba(0,0,0,0.7)")
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, width, height)

  const active = activeLineIndex(lines, time)
  const textAt = (index: number) => lines[index]?.text.trim() ?? ""
  const current = active >= 0 ? textAt(active) : ""
  const words = current ? current.split(/\s+/) : []
  // every word is lit by 80% of the line, so trailing silence does not leave words dim
  const reveal = Math.min(1, lineProgressAt(lines, active, time, duration) / 0.8)
  const lit = words.length ? Math.min(words.length - 1, Math.floor(reveal * words.length)) : -1

  let size = wide ? 84 : 66
  const smallest = wide ? 54 : 44
  const mostRows = wide ? 3 : 4
  let rows: number[][] = []
  const measure = (text: string) => ctx.measureText(text).width
  for (; size >= smallest; size -= 6) {
    ctx.font = `800 ${size}px ${SANS}`
    rows = layoutWords(measure, words, wide ? 1040 : 620)
    if (rows.length <= mostRows) break
  }
  const lineHeight = size * 1.22
  const centerY = wide ? 366 : 650
  const first = centerY - ((rows.length - 1) * lineHeight) / 2

  ctx.textAlign = "left"
  rows.forEach((row, rowIndex) => {
    const gap = measure(" ")
    const total = row.reduce((sum, i) => sum + measure(words[i]), 0) + gap * (row.length - 1)
    let x = midX - total / 2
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
    ctx.fillText("♪", midX, centerY)
  }

  // brand across the top, what is playing along the bottom
  ctx.save()
  ctx.font = `600 22px ${SANS}`
  setTracking(ctx, 6)
  const name = "SONETOPIA"
  const nameWidth = ctx.measureText(name).width
  const startX = midX - (46 + 14 + nameWidth) / 2
  const brandY = wide ? top + 24 : 237
  drawLogo(ctx, assets.logo, startX, brandY - 23, 46, "#ffffff")
  ctx.textAlign = "left"
  ctx.fillStyle = "rgba(255,255,255,0.8)"
  ctx.fillText(name, startX + 60, brandY + 1)
  ctx.restore()
  ctx.font = `500 22px ${SANS}`
  ctx.fillStyle = "rgba(255,255,255,0.45)"
  ctx.fillText(ellipsize(ctx, `${title} · ${artist || "Unknown artist"}`, wide ? 900 : 600), midX, bottom - (wide ? 14 : 24))

  const reach = wide ? 960 : 620
  const above = first - lineHeight / 2 - 56
  const below = first + (rows.length - 0.5) * lineHeight + 56
  ctx.font = `600 32px ${SANS}`
  ctx.fillStyle = "rgba(255,255,255,0.35)"
  ctx.fillText(ellipsize(ctx, textAt(active - 1), reach), midX, Math.max(wide ? 136 : 340, above))
  ctx.font = `500 29px ${SANS}`
  ctx.fillStyle = "rgba(255,255,255,0.3)"
  const next = active >= 0 ? textAt(active + 1) : ""
  ctx.fillText(ellipsize(ctx, next, reach), midX, Math.min(wide ? 616 : 990, below))
}
