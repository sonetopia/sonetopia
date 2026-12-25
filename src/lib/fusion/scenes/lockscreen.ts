import { between, clamp, mix, settle, type Rect } from "@/lib/fusion/camera"
import { riseBlock, setWords, type Block, type Brush, type Measure } from "@/lib/fusion/brush"
import { MESSENGERS, messengerIcon } from "@/lib/fusion/brands"
import type { Act, FilmLine } from "@/lib/fusion/film"
import { pick, randomFrom } from "@/lib/fusion/random"
import { css, shorten, type SceneSet, type Song } from "@/lib/fusion/scenes/scene"

/**
 * An iPhone that is lying there while the lyrics come in as messages. A neighbour that is a picture
 * here is what is open on the phone: the last scene is what the first message interrupts, and the
 * next one opens from the message that is tapped.
 */

const FACE = '"SF Pro Text", -apple-system, BlinkMacSystemFont, Inter, "Helvetica Neue", sans-serif'
const TEXT = `400 $ ${FACE}`
const SEMIBOLD = `600 $ ${FACE}`
const CLOCK = `600 $ "SF Pro Rounded", ${FACE}`

const WIDTH = 860
const HEIGHT = 1864
const SCREEN: Rect = { x: 0, y: 0, w: WIDTH, h: HEIGHT }
const CORNER = 118
const BEZEL = 22
const SIDE = 26
const ICON = 92
const LETTERS = 45

const minutes = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`
}

type Message = { line: FilmLine; block: Block; box: Rect }

export function buildLockscreen(act: Act, song: Song, measure: Measure): SceneSet {
  const random = randomFrom(act.seed)
  const app = pick(random, MESSENGERS)
  const isOverApp = act.picture === "last"
  const sender = shorten(measure, song.artist || "Unknown", SEMIBOLD, 36, 470)
  // over an app they come in at the top, on the lock screen under the clock
  let y = isOverApp ? 128 : 610
  const left = SIDE + 28 + ICON + 28
  const messages = act.isTitle
    ? []
    : act.lines.map((line): Message => {
        const block = setWords(measure, line.words, {
          x: left,
          y: y + 78,
          width: WIDTH - SIDE - 34 - left,
          font: TEXT,
          size: LETTERS,
          leading: 1.2,
        })
        const box = { x: SIDE, y, w: WIDTH - SIDE * 2, h: Math.max(ICON + 56, block.bounds.h + 106) }
        y += box.h + 18
        return { line, block, box }
      })
  const card: Rect = { x: SIDE, y: Math.max(HEIGHT - 520, y + 40), w: WIDTH - SIDE * 2, h: 372 }
  const hasPlayer = act.isTitle || (!isOverApp && card.y + card.h < HEIGHT - 100)
  const titles = act.isTitle
    ? act.lines.map((line, index) =>
        setWords(measure, line.words.map((word) => ({ ...word })), {
          x: card.x + 214,
          y: card.y + (index === 0 ? 44 : 118),
          width: 10_000,
          font: index === 0 ? SEMIBOLD : TEXT,
          size: index === 0 ? 46 : 38,
        })
      )
    : []
  const { tint } = song
  const last = messages[messages.length - 1]

  const paintWallpaper = (brush: Brush) => {
    const { ctx } = brush
    const dim = tint.map((channel) => channel * 0.32) as typeof tint
    const base = ctx.createLinearGradient(0, 0, WIDTH * 0.4, HEIGHT)
    base.addColorStop(0, css(dim))
    base.addColorStop(0.55, css(tint.map((channel) => channel * 0.62) as typeof tint))
    base.addColorStop(1, css(tint.map((channel) => channel * 0.14) as typeof tint))
    brush.box(0, 0, WIDTH, HEIGHT, base)
    const glow = ctx.createRadialGradient(WIDTH * 0.82, HEIGHT * 0.34, 0, WIDTH * 0.82, HEIGHT * 0.34, WIDTH * 0.95)
    glow.addColorStop(0, css(tint, 0.75))
    glow.addColorStop(1, css(tint, 0))
    brush.box(0, 0, WIDTH, HEIGHT, glow)
    const shade = ctx.createRadialGradient(WIDTH * 0.1, HEIGHT * 0.72, 0, WIDTH * 0.1, HEIGHT * 0.72, WIDTH * 0.9)
    shade.addColorStop(0, "rgba(10,8,24,0.6)")
    shade.addColorStop(1, "rgba(10,8,24,0)")
    brush.box(0, 0, WIDTH, HEIGHT, shade)
  }

  const paintStatus = (brush: Brush, time: number) => {
    // the island, and what is around it
    brush.box(WIDTH / 2 - 122, 24, 244, 70, "#000000", 35)
    if (isOverApp) brush.text(minutes(time), 112, 72, SEMIBOLD, 34, "#ffffff", "center")
    for (let bar = 0; bar < 4; bar += 1) brush.box(666 + bar * 11, 66 - bar * 6, 7.5, 10 + bar * 6, "#ffffff", 2)
    for (const [radius, thickness] of [[24, 6], [14, 6]]) {
      brush.ring(738, 76, radius, "#ffffff", thickness, Math.PI * 1.25, Math.PI * 1.75)
    }
    brush.circle(738, 73, 4.5, "#ffffff")
    brush.frame(770, 48, 50, 26, "rgba(255,255,255,0.6)", 2.6, 9)
    brush.box(774, 52, 34, 18, "#ffffff", 5)
  }

  const paintClock = (brush: Brush, time: number) => {
    // the clock of this phone is the song's
    brush.text(minutes(time), WIDTH / 2, 420, CLOCK, 236, "rgba(255,255,255,0.93)", "center")
    brush.text(shorten(measure, song.title, SEMIBOLD, 42, WIDTH - 160), WIDTH / 2, 196, SEMIBOLD, 42, "rgba(255,255,255,0.85)", "center")
  }

  const paintPlayer = (brush: Brush, time: number) => {
    brush.box(card.x, card.y, card.w, card.h, "rgba(28,26,34,0.55)", 58)
    const art = { x: card.x + 36, y: card.y + 36, w: 146, h: 146 }
    if (song.cover) brush.image(song.cover, art, 20)
    else {
      brush.box(art.x, art.y, art.w, art.h, "#FE8147", 20)
      brush.text("♪", art.x + art.w / 2, art.y + 106, SEMIBOLD, 96, "#ffffff", "center")
    }
    if (act.isTitle) {
      // a long title is cut off by the card, as on the phone
      brush.window({ x: card.x + 206, y: card.y, w: card.w - 236, h: card.h }, { x: card.x + 206, y: card.y, w: card.w - 236, h: card.h }, 0, (inside) =>
        titles.forEach((block, index) => riseBlock(inside, block, time, index === 0 ? "#ffffff" : "rgba(255,255,255,0.7)"))
      )
    } else {
      brush.text(shorten(measure, song.title, SEMIBOLD, 40, card.w - 250), card.x + 214, card.y + 100, SEMIBOLD, 40, "#ffffff")
      brush.text(shorten(measure, song.artist, TEXT, 36, card.w - 250), card.x + 214, card.y + 150, TEXT, 36, "rgba(255,255,255,0.7)")
    }
    const track = card.w - 72
    const played = song.duration > 0 ? clamp(time / song.duration) : 0
    brush.box(card.x + 36, card.y + 214, track, 13, "rgba(255,255,255,0.28)", 6.5)
    brush.box(card.x + 36, card.y + 214, Math.max(13, track * played), 13, "rgba(255,255,255,0.95)", 6.5)
    brush.text(minutes(time), card.x + 36, card.y + 262, TEXT, 26, "rgba(255,255,255,0.6)")
    brush.text(`-${minutes(song.duration - time)}`, card.x + card.w - 36, card.y + 262, TEXT, 26, "rgba(255,255,255,0.6)", "right")
    const cx = WIDTH / 2
    const cy = card.y + 308
    brush.box(cx - 22, cy - 26, 15, 52, "#ffffff", 4)
    brush.box(cx + 7, cy - 26, 15, 52, "#ffffff", 4)
    for (const side of [-1, 1]) {
      for (const shift of [0, 34]) {
        const x = cx + side * (120 + shift)
        const { ctx } = brush
        if (!brush.sees(x - 40, cy - 30, 80, 60)) continue
        ctx.fillStyle = "#ffffff"
        ctx.beginPath()
        ctx.moveTo(x, cy - 21)
        ctx.lineTo(x + side * 34, cy)
        ctx.lineTo(x, cy + 21)
        ctx.fill()
      }
    }
  }

  const paintMessage = (brush: Brush, { line, block, box }: Message, time: number) => {
    // it comes with the first word, not after it
    const there = settle(between(line.at - 0.16, line.at + 0.3, time))
    if (there <= 0) return
    const tapped = line === last?.line ? between(act.leaves - 0.3, act.leaves - 0.12, time) : 0
    const zoom = (0.86 + 0.14 * there) * (1 - 0.035 * Math.sin(Math.min(1, tapped) * Math.PI))
    brush.moved(0, (1 - there) * (isOverApp ? -90 : 90), zoom, [box.x + box.w / 2, box.y + box.h / 2], (inside) =>
      inside.faded(there * 1.6, () => {
        inside.shadow(box.x, box.y, box.w, box.h, 52, 22, 0.3)
        inside.box(box.x, box.y, box.w, box.h, "rgba(246,246,250,0.94)", 52)
        const top = box.y + 28
        if (song.cover) {
          inside.image(song.cover, { x: box.x + 28, y: top, w: ICON, h: ICON }, ICON / 2)
          messengerIcon(inside, app, box.x + 28 + ICON - 38, top + ICON - 38, 46)
        } else {
          messengerIcon(inside, app, box.x + 28, top, ICON)
        }
        inside.text(sender, left, box.y + 62, SEMIBOLD, 36, "#111114")
        const ago = Math.floor(time - line.at)
        inside.text(ago < 4 ? "now" : `${ago}s ago`, box.x + box.w - 34, box.y + 60, TEXT, 30, "rgba(60,60,67,0.6)", "right")
        riseBlock(inside, block, time, "#111114")
      })
    )
  }

  return {
    frame: { x: -BEZEL, y: -BEZEL, w: WIDTH + BEZEL * 2, h: HEIGHT + BEZEL * 2 },
    lines: act.isTitle ? act.lines.map(() => card) : messages.map(({ box }) => box),
    closest: 720,
    picture: act.picture ? SCREEN : null,
    paint(brush, time, showPicture) {
      const { ctx } = brush
      const room = ctx.createRadialGradient(WIDTH / 2, HEIGHT * 0.45, WIDTH * 0.3, WIDTH / 2, HEIGHT * 0.45, HEIGHT)
      room.addColorStop(0, css(tint.map((channel) => channel * 0.42) as typeof tint))
      room.addColorStop(1, "#050507")
      brush.flood(room)
      brush.shadow(-BEZEL, -BEZEL, WIDTH + BEZEL * 2, HEIGHT + BEZEL * 2, CORNER + BEZEL, 70, 0.6)
      brush.box(WIDTH + BEZEL - 4, 420, 11, 190, "#55555c", 4)
      brush.box(-BEZEL - 7, 330, 11, 70, "#55555c", 4)
      brush.box(-BEZEL - 7, 460, 11, 130, "#55555c", 4)
      brush.box(-BEZEL, -BEZEL, WIDTH + BEZEL * 2, HEIGHT + BEZEL * 2, "#6c6c74", CORNER + BEZEL)
      brush.box(-BEZEL + 5, -BEZEL + 5, WIDTH + BEZEL * 2 - 10, HEIGHT + BEZEL * 2 - 10, "#050506", CORNER + BEZEL - 5)

      brush.window(SCREEN, SCREEN, CORNER, (screen) => {
        if (isOverApp) {
          showPicture(SCREEN, CORNER)
          // the app steps back for the messages
          const dimmed = settle(between(act.lines[0].at - 0.2, act.lines[0].at + 0.6, time))
          screen.box(0, 0, WIDTH, HEIGHT, `rgba(8,8,14,${0.5 * dimmed})`)
        } else {
          paintWallpaper(screen)
          paintClock(screen, time)
        }
        if (hasPlayer) paintPlayer(screen, time)
        for (const message of messages) paintMessage(screen, message, time)
        if (act.picture === "next") {
          const from = last?.box ?? card
          const open = settle(between(act.leaves - 0.14, act.leaves + (act.end - act.leaves) * 0.5, time))
          if (open > 0) {
            const box = {
              x: mix(from.x, SCREEN.x, open),
              y: mix(from.y, SCREEN.y, open),
              w: mix(from.w, SCREEN.w, open),
              h: mix(from.h, SCREEN.h, open),
            }
            screen.faded(open * 4, () => showPicture(box, mix(52, CORNER, open)))
          }
        }
        paintStatus(screen, time)
        screen.box(WIDTH / 2 - 140, HEIGHT - 26, 280, 10, "rgba(255,255,255,0.85)", 5)
      })
    },
  }
}
