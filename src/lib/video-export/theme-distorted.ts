import { glitchText, hashText, lineProgressAt } from "@/lib/animated-lyrics"
import { activeLineIndex } from "@/lib/lyrics"
import {
  FRAME_HEIGHT,
  FRAME_WIDTH,
  SANS,
  VT,
  drawLogo,
  ellipsize,
  layoutWords,
  type FrameInput,
} from "@/lib/video-export/frame-kit"

/** One word per line is "wrong": it bleeds red and flickers. */
function pickHauntedWord(text: string) {
  const words = text.split(" ")
  if (words.length < 3) return -1
  const candidates = words.map((w, i) => (w.length >= 4 ? i : -1)).filter((i) => i >= 0)
  if (!candidates.length) return -1
  return candidates[hashText(text) % candidates.length]
}

function osdTime(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`
}

/** Found-footage VHS: each line arrives as noise and tunes in. */
export function drawDistorted(
  ctx: CanvasRenderingContext2D,
  { lines, time, duration, assets }: FrameInput
) {
  ctx.fillStyle = "#08070a"
  ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT)
  const glow = ctx.createRadialGradient(360, 640, 0, 360, 640, 640)
  glow.addColorStop(0, "rgba(110,10,28,0.22)")
  glow.addColorStop(1, "rgba(110,10,28,0)")
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT)

  // the logo as a ghost on the tape, split into the same red and cyan as the text
  const ghost = 540
  const ghostX = (FRAME_WIDTH - ghost) / 2
  const ghostY = 640 - ghost / 2
  ctx.globalAlpha = 0.05
  drawLogo(ctx, assets.logo, ghostX - 7, ghostY, ghost, "#ff2050")
  drawLogo(ctx, assets.logo, ghostX + 7, ghostY, ghost, "#00dcff")
  ctx.globalAlpha = 0.06
  drawLogo(ctx, assets.logo, ghostX, ghostY, ghost, "#ecebe8")
  ctx.globalAlpha = 1

  const active = activeLineIndex(lines, time)
  const text = active >= 0 ? lines[active].text.trim().replace(/\s+/g, " ") : ""
  const previous = active > 0 ? lines[active - 1].text.trim() : ""
  const progress = lineProgressAt(lines, active, time, duration)

  // 5 ticks a second keeps the noise alive without strobing
  const tick = Math.floor(time * 5)
  const entry = progress < 0.22 ? 1 - progress / 0.22 : 0
  const relapse = entry === 0 && text && hashText(`${active}:${tick}`) % 23 === 0 ? 0.3 : 0
  const intensity = Math.max(entry, relapse)
  const shown = text ? glitchText(text, active * 31 + tick, intensity * 0.9).toUpperCase() : ""
  const haunted = text ? pickHauntedWord(text) : -1
  const aberration = 1.5 + intensity * 6

  ctx.textAlign = "center"
  ctx.fillStyle = "rgba(255,255,255,0.13)"
  ctx.font = `600 24px ${SANS}`
  ctx.fillText(ellipsize(ctx, previous.toUpperCase(), 600), FRAME_WIDTH / 2, 560)

  if (shown) {
    const words = shown.split(" ")
    ctx.font = `800 60px ${SANS}`
    const measure = (t: string) => ctx.measureText(t).width
    const rows = layoutWords(measure, words, 610)
    const lineHeight = 74
    const centerY = 700
    const first = centerY - ((rows.length - 1) * lineHeight) / 2
    const seed = active

    const paint = (dx: number, color: string | null, bandOnly = false) => {
      ctx.save()
      if (bandOnly) {
        const band = 40 + (hashText(`b${tick}`) % 45)
        const top = first - lineHeight / 2 + ((rows.length * lineHeight) * band) / 100
        ctx.beginPath()
        ctx.rect(0, top, FRAME_WIDTH, 34)
        ctx.clip()
      }
      ctx.textAlign = "left"
      rows.forEach((row, rowIndex) => {
        const gap = measure(" ")
        const total = row.reduce((sum, i) => sum + measure(words[i]), 0) + gap * (row.length - 1)
        let x = (FRAME_WIDTH - total) / 2 + dx
        row.forEach((wordIndex) => {
          const isHaunted = wordIndex === haunted
          const flicker = isHaunted && Math.sin(time * 40) > -0.4
          ctx.fillStyle = color ?? (isHaunted ? (flicker ? "#ff2a4f" : "#7a1226") : "#ecebe8")
          let cursor = x
          Array.from(words[wordIndex]).forEach((ch, i) => {
            const h = Math.abs(Math.imul(seed + 3, 2246822519) ^ Math.imul(wordIndex * 7 + i + 11, 3266489917))
            const dy = ((h % 5) - 2) * 0.9
            ctx.fillText(ch, cursor, first + rowIndex * lineHeight + dy)
            cursor += measure(ch)
          })
          x += measure(words[wordIndex]) + gap
        })
      })
      ctx.restore()
    }
    paint(-aberration, "rgba(255,32,80,0.7)")
    paint(aberration, "rgba(0,220,255,0.55)")
    paint(0, null)
    if (intensity > 0.35) {
      const offset = (hashText(`t${tick}`) % 2 === 0 ? 1 : -1) * intensity * 22
      paint(offset, "rgba(255,255,255,0.8)", true)
    }
  } else {
    ctx.fillStyle = "rgba(255,255,255,0.45)"
    ctx.font = `400 46px ${VT}`
    ctx.fillText("NO SIGNAL", FRAME_WIDTH / 2, 700)
  }

  // grain, scanlines, tracking band, vignette
  ctx.fillStyle = "rgba(255,255,255,0.07)"
  for (let i = 0; i < 220; i++) {
    const h = Math.abs(Math.imul(tick + 1, 2654435761) ^ Math.imul(i + 5, 1597334677))
    ctx.fillRect(h % FRAME_WIDTH, (h >> 10) % FRAME_HEIGHT, 3, 2)
  }
  ctx.fillStyle = "rgba(0,0,0,0.14)"
  for (let line = 0; line < FRAME_HEIGHT; line += 4) ctx.fillRect(0, line, FRAME_WIDTH, 1.5)
  const bandY = ((time * 160) % (FRAME_HEIGHT + 260)) - 200
  const band = ctx.createLinearGradient(0, bandY, 0, bandY + 200)
  band.addColorStop(0, "rgba(255,255,255,0)")
  band.addColorStop(0.5, "rgba(255,255,255,0.05)")
  band.addColorStop(1, "rgba(255,255,255,0)")
  ctx.fillStyle = band
  ctx.fillRect(0, bandY, FRAME_WIDTH, 200)
  const vignette = ctx.createRadialGradient(360, 640, 330, 360, 640, 820)
  vignette.addColorStop(0, "rgba(0,0,0,0)")
  vignette.addColorStop(1, "rgba(0,0,0,0.85)")
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT)

  // on-screen display, kept inside the safe zone
  ctx.font = `400 34px ${VT}`
  ctx.fillStyle = "rgba(255,255,255,0.7)"
  ctx.shadowColor = "rgba(255,255,255,0.35)"
  ctx.shadowBlur = 6
  ctx.textAlign = "left"
  ctx.fillText("PLAY ▶", 44, 318)
  ctx.textAlign = "center"
  ctx.fillText("SONETOPIA", FRAME_WIDTH / 2, 318)
  ctx.textAlign = "left"
  ctx.fillText(`SP ${osdTime(time)}`, 44, 990)
  ctx.textAlign = "right"
  ctx.fillText("AM 3:33", FRAME_WIDTH - 44, 990)
  ctx.fillStyle = Math.sin(time * 6) > -0.5 ? "rgba(255,42,79,0.85)" : "rgba(255,42,79,0.3)"
  ctx.fillText("● REC", FRAME_WIDTH - 44, 318)
  ctx.shadowBlur = 0
  ctx.textAlign = "center"
}
