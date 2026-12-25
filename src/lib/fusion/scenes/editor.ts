import { between, clamp, settle, type Rect } from "@/lib/fusion/camera"
import { setWords, writtenWords, type Block, type Brush, type Measure, type PlacedWord } from "@/lib/fusion/brush"
import { capcutIcon, premiereIcon } from "@/lib/fusion/brands"
import type { Act, FilmLine } from "@/lib/fusion/film"
import { pick, randomFrom } from "@/lib/fusion/random"
import { PHONE_BAR, clock, fitSize, paintDesk, paintPhoneBar } from "@/lib/fusion/scenes/parts"
import { shorten, type SceneSet, type Song } from "@/lib/fusion/scenes/scene"

/**
 * A video of the song while it is being edited, in CapCut on a phone and in Premiere Pro on a
 * screen: every word is a clip on the timeline, and the playhead goes over them.
 */

const TEXT = "400 $ Inter, sans-serif"
const BOLD = "600 $ Inter, sans-serif"
const CAPTION = '700 $ "Plus Jakarta Sans", Inter, sans-serif'

const PHONE = {
  back: "#0F0F10",
  panel: "#18181A",
  track: "#1F1F22",
  text: "#F2F2F3",
  faint: "#8C8C92",
  head: "#FFFFFF",
  clips: ["#C96F4A", "#B85C7E", "#7D64C8"],
  sound: "#2B4E86",
  wave: "#7FB0FF",
}
const SCREEN: typeof PHONE = {
  back: "#161616",
  panel: "#1E1E1E",
  track: "#262626",
  text: "#D6D6D6",
  faint: "#8A8A8A",
  head: "#3E9BFF",
  clips: ["#A88BE0", "#D983B5", "#5FA8D9"],
  sound: "#1E6B52",
  wave: "#6FD6AE",
}

type Track = { line: FilmLine; block: Block }

/** As in an editor: minutes, seconds and frames. */
function timecode(time: number) {
  const pad = (value: number) => String(Math.floor(value)).padStart(2, "0")
  return `00:${pad(time / 60)}:${pad(time % 60)}:${pad((time % 1) * 30)}`
}

export function buildEditor(act: Act, song: Song, measure: Measure): SceneSet {
  const random = randomFrom(act.seed)
  const isTall = song.shape === "tall"
  const colors = isTall ? PHONE : SCREEN
  const width = isTall ? 900 : 1600
  const clip = pick(random, colors.clips)
  const ink = isTall ? "#FFFFFF" : "#17131F"
  const size = isTall ? 58 : 50
  const pad = size * 0.38
  const spacing = 7

  const bar = isTall ? PHONE_BAR + 96 : 84
  const hasPicture = act.picture !== null
  // what the video looks like at this moment
  const screen: Rect = isTall
    ? { x: hasPicture ? 40 : 90, y: bar + 12, w: hasPicture ? 820 : 720, h: hasPicture ? 860 : 640 }
    : { x: 700, y: bar + 52, w: 840, h: 472 }
  const controls = screen.y + screen.h + (isTall ? 20 : 12)
  const timeline = controls + (isTall ? 92 : 78)
  const heads = isTall ? 0 : 150
  const from = heads + (isTall ? 34 : 24)
  const room = width - from - (isTall ? 34 : 60)

  let y = timeline + (isTall ? 70 : 58)
  const tracks = act.lines.map((line): Track => {
    const fitting = fitSize(measure, line.words, BOLD, size, room - pad * 2)
    const block = setWords(measure, line.words, {
      x: from + pad,
      y,
      width: room - pad * 2,
      font: BOLD,
      size: fitting,
      leading: 1.72,
      gap: pad * 2 + spacing,
    })
    y += block.bounds.h + size * 0.34
    return { line, block }
  })
  const film = { y: y + 10, h: isTall ? 116 : 92 }
  const sound = { y: film.y + film.h + 12, h: isTall ? 78 : 92 }
  const tools = isTall ? 168 : 0
  const height = Math.max(isTall ? 1640 : 980, sound.y + sound.h + tools + (isTall ? 60 : 90))
  const waves = Array.from({ length: isTall ? 90 : 150 }, (_, index) => 0.2 + 0.8 * Math.abs(Math.sin(index * 0.7) * Math.sin(index * 0.23 + 1)) * (0.5 + random() * 0.5))
  const project = song.title || "Untitled"

  const boxOf = (word: PlacedWord, block: Block): Rect => {
    const h = block.size * 1.46
    return { x: word.x - pad, y: word.y - block.size * 0.34 - h / 2, w: word.w + pad * 2, h }
  }

  /** The playhead goes along with the words, from one row to the next. */
  const headAt = (time: number) => {
    const words = tracks.flatMap(({ block }) => block.words.map((word) => ({ word, block })))
    const passed = words.filter(({ word }) => time >= word.from)
    const now = passed[passed.length - 1]
    if (!now) return from
    const box = boxOf(now.word, now.block)
    const next = words[passed.length]
    const until = next ? next.word.from : now.word.to
    return box.x + box.w * clamp((time - now.word.from) / Math.max(0.05, until - now.word.from))
  }

  const paintClips = (brush: Brush, time: number) => {
    for (const { block } of tracks) {
      block.words.forEach((word) => {
        const there = settle(between(word.from - 0.05, word.from + 0.2, time))
        if (there <= 0) return
        const box = boxOf(word, block)
        const isOn = time >= word.from && time < word.to + 0.12
        // it is dropped onto its track
        const drop = (1 - there) * -26
        brush.faded(there, () => {
          brush.box(box.x, box.y + drop, box.w, box.h, clip, isTall ? 12 : 6)
          if (!isTall) brush.box(box.x, box.y + drop, box.w, 7, "rgba(255,255,255,0.28)", [6, 6, 0, 0])
          brush.text(word.text, word.x, word.y + drop, word.font, block.size, ink)
          if (isOn) brush.frame(box.x, box.y + drop, box.w, box.h, "#ffffff", 4, isTall ? 12 : 6)
        })
      })
    }
  }

  const paintScreen = (brush: Brush, time: number, showPicture: (box: Rect, radius: number) => void) => {
    const { x, y: top, w, h } = screen
    if (!brush.sees(x, top, w, h)) return
    const paintVideo = () => {
      if (song.cover) brush.image(song.cover, screen)
      else brush.box(x, top, w, h, clip)
      brush.box(x, top, w, h, "rgba(0,0,0,0.36)")
      // the words that are on the timeline are in the video
      const now = tracks.filter(({ line }) => time >= line.at).pop()
      if (!now) return
      const text = writtenWords(now.line, time)
      if (!text) return
      const letters = isTall ? 52 : 46
      const rows: string[] = []
      for (const word of text.split(" ")) {
        const last = rows[rows.length - 1]
        if (last !== undefined && measure(`${last} ${word}`, CAPTION, letters) < w - 80) rows[rows.length - 1] = `${last} ${word}`
        else rows.push(word)
      }
      rows.forEach((row, index) =>
        brush.text(row, x + w / 2, top + h * 0.56 + (index - (rows.length - 1) / 2) * letters * 1.24, CAPTION, letters, "#ffffff", "center")
      )
    }
    if (act.picture === "last") showPicture(screen, 0)
    else {
      paintVideo()
      if (act.picture === "next") brush.faded(between(act.leaves - 0.32, act.leaves - 0.04, time), () => showPicture(screen, 0))
    }
  }

  const paintSound = (brush: Brush) => {
    brush.box(from, sound.y, room, sound.h, colors.sound, isTall ? 10 : 4)
    const step = room / waves.length
    waves.forEach((wave, index) => {
      const h = wave * sound.h * 0.66
      brush.box(from + index * step + 1, sound.y + sound.h * 0.58 - h / 2, step * 0.55, h, colors.wave)
    })
    brush.text(`♪ ${shorten(measure, `${project}${song.artist ? ` - ${song.artist}` : ""}`, TEXT, 20, room - 60)}`, from + 12, sound.y + 23, TEXT, 20, colors.text)
  }

  const paintFilm = (brush: Brush) => {
    brush.box(from, film.y, room, film.h, isTall ? "#2A2A2E" : "#6B7FC4", isTall ? 10 : 4)
    if (!song.cover || !brush.sees(from, film.y, room, film.h)) return
    const top = isTall ? film.y : film.y + 24
    const h = isTall ? film.h : film.h - 28
    const many = Math.ceil(room / h)
    for (let index = 0; index < many; index += 1) {
      const x = from + index * h
      brush.image(song.cover, { x, y: top, w: Math.min(h - 1.5, from + room - x), h })
    }
    if (!isTall) brush.text(`${project}.mp4 [V]`, from + 8, film.y + 18, TEXT, 16, "#10152A")
  }

  const paintHead = (brush: Brush, time: number) => {
    const x = headAt(time)
    const bottom = sound.y + sound.h + 16
    if (isTall) {
      brush.box(x - 2.5, timeline + 30, 5, bottom - timeline - 30, colors.head, 2.5)
      return
    }
    brush.box(x - 1.6, timeline + 20, 3.2, bottom - timeline - 20, colors.head)
    brush.box(x - 11, timeline + 8, 22, 15, colors.head, 3)
    brush.line([[x - 8, timeline + 23], [x, timeline + 32], [x + 8, timeline + 23]], colors.head, 4)
  }

  const paintRuler = (brush: Brush, time: number) => {
    const start = Math.floor(Math.min(time, act.lines[0].at) / 5) * 5
    const step = isTall ? 104 : 130
    for (let index = 0; from + index * step < width; index += 1) {
      const x = from + index * step
      brush.text(isTall ? clock(start + index) : timecode(start + index).slice(3), x, timeline + (isTall ? 34 : 26), TEXT, isTall ? 21 : 15, colors.faint, isTall ? "center" : "left")
      for (let tick = 1; tick < 5; tick += 1) brush.box(x + (tick * step) / 5, timeline + (isTall ? 26 : 34), 1.6, 8, "#4A4A50")
    }
  }

  const paintPhone = (brush: Brush, time: number) => {
    paintPhoneBar(brush, width, time, colors.text)
    const middle = PHONE_BAR + 50
    brush.line([[44, middle - 14], [72, middle + 14]], colors.text, 4.5)
    brush.line([[72, middle - 14], [44, middle + 14]], colors.text, 4.5)
    capcutIcon(brush, 112, middle - 28, 56, colors.text)
    brush.text(shorten(measure, project, BOLD, 30, 270), 186, middle + 11, BOLD, 30, colors.text)
    brush.box(width - 396, middle - 30, 156, 60, colors.track, 14)
    brush.text("1080P", width - 318, middle + 10, BOLD, 28, colors.text, "center")
    brush.box(width - 220, middle - 34, 184, 68, "#FFFFFF", 16)
    brush.text("Export", width - 128, middle + 11, BOLD, 31, "#0F0F10", "center")

    const row = controls + 40
    brush.text(clock(time), 36, row + 10, BOLD, 27, colors.text)
    brush.text(`/ ${clock(song.duration)}`, 36 + measure(clock(time), BOLD, 27) + 10, row + 10, TEXT, 27, colors.faint)
    brush.box(width / 2 - 15, row - 18, 10, 36, colors.text, 3)
    brush.box(width / 2 + 5, row - 18, 10, 36, colors.text, 3)
    brush.ring(width - 176, row + 2, 16, colors.text, 4, Math.PI * 1.05, Math.PI * 2.35)
    brush.line([[width - 204, row - 12], [width - 192, row + 2], [width - 178, row - 8]], colors.text, 4)
    brush.ring(width - 100, row + 2, 16, colors.faint, 4, Math.PI * 0.65, Math.PI * 1.95)
    brush.line([[width - 72, row - 12], [width - 84, row + 2], [width - 98, row - 8]], colors.faint, 4)

    const top = height - tools
    brush.box(0, top, width, tools, colors.panel)
    const marks = ["Edit", "Audio", "Text", "Effects", "Overlay", "Captions", "Filters"]
    marks.forEach((label, index) => {
      const x = 68 + index * 128
      const isOn = label === "Text"
      const paint = isOn ? "#00E1FF" : colors.text
      if (label === "Text") brush.text("T", x, top + 68, BOLD, 50, paint, "center")
      else if (label === "Audio") {
        brush.circle(x - 8, top + 60, 9, paint)
        brush.line([[x + 1, top + 60], [x + 1, top + 32], [x + 15, top + 38]], paint, 4)
      } else if (label === "Edit") {
        brush.line([[x - 14, top + 32], [x + 12, top + 62]], paint, 4)
        brush.line([[x + 14, top + 32], [x - 12, top + 62]], paint, 4)
        brush.ring(x - 14, top + 66, 6, paint, 4)
        brush.ring(x + 14, top + 66, 6, paint, 4)
      } else if (index % 2 === 0) brush.frame(x - 18, top + 34, 36, 32, paint, 4, 7)
      else brush.ring(x, top + 50, 17, paint, 4)
      brush.text(label, x, top + 106, TEXT, 23, isOn ? paint : colors.faint, "center")
    })
    brush.box(width / 2 - 130, height - 26, 260, 9, colors.text, 4.5)
  }

  const paintDesktop = (brush: Brush, time: number) => {
    brush.box(0, 0, width, 34, "#2B2B2B")
    premiereIcon(brush, 12, 6, 22)
    let x = 48
    for (const item of ["File", "Edit", "Clip", "Sequence", "Markers", "Graphics and Titles", "View", "Window", "Help"]) {
      brush.text(item, x, 23, TEXT, 15, colors.text)
      x += measure(item, TEXT, 15) + 22
    }
    brush.text(shorten(measure, `${project}.prproj`, TEXT, 15, 300), width - 24, 23, TEXT, 15, colors.faint, "right")
    brush.box(0, 34, width, 44, colors.panel)
    ;["Import", "Edit", "Export"].forEach((item, index) => {
      const isOpen = item === "Edit"
      brush.text(item, 40 + index * 82, 62, isOpen ? BOLD : TEXT, 17, isOpen ? "#ffffff" : colors.faint)
      if (isOpen) brush.box(40 + index * 82, 74, 32, 3, "#ffffff")
    })
    brush.text("EDITED", width / 2, 62, TEXT, 13, colors.faint, "center")

    // what a clip is made of, on the left
    const panel = { x: 8, y: bar, w: 616, h: timeline - bar - 10 }
    brush.box(panel.x, panel.y, panel.w, panel.h, colors.panel, 4)
    brush.text("Effect Controls", 26, bar + 26, BOLD, 16, "#ffffff")
    brush.box(26, bar + 34, 122, 2.4, colors.head)
    brush.text("Lumetri Scopes", 172, bar + 26, TEXT, 16, colors.faint)
    const now = tracks.filter(({ line }) => time >= line.at).pop() ?? tracks[0]
    brush.text(shorten(measure, now.line.text, TEXT, 17, 540), 26, bar + 72, TEXT, 17, colors.text)
    const rows = [
      ["fx  Motion", ""],
      ["Position", "960.0   540.0"],
      ["Scale", (100 + between(now.line.at, now.line.until, time) * 8).toFixed(1)],
      ["Rotation", "0.0°"],
      ["fx  Opacity", ""],
      ["Opacity", "100.0 %"],
      ["Blend Mode", "Normal"],
      ["fx  Text", ""],
      ["Source Text", "Plus Jakarta Sans"],
    ]
    rows.forEach(([label, value], index) => {
      const at = bar + 112 + index * 46
      if (at > panel.y + panel.h - 10) return
      const isHead = value === ""
      if (isHead) brush.box(16, at - 24, 600, 36, colors.track, 3)
      brush.text(label, isHead ? 30 : 60, at, isHead ? BOLD : TEXT, 17, colors.text)
      if (!isHead) {
        brush.text(value, 300, at, TEXT, 17, colors.head)
        brush.ring(42, at - 6, 6, colors.faint, 1.8)
      }
    })

    brush.box(634, bar, width - 642, timeline - bar - 10, colors.panel, 4)
    brush.text(shorten(measure, `Program: ${project}`, BOLD, 16, 420), 652, bar + 26, BOLD, 16, "#ffffff")
    const row = controls + 34
    brush.text(timecode(time), 652, row, TEXT, 21, colors.head)
    brush.text(timecode(song.duration), width - 26, row, TEXT, 17, colors.faint, "right")
    const middle = screen.x + screen.w / 2
    brush.box(middle - 9, row - 18, 6, 22, colors.text)
    brush.box(middle + 3, row - 18, 6, 22, colors.text)
    for (const way of [-1, 1]) {
      brush.line([[middle + way * 50 - way * 6, row - 16], [middle + way * 50 + way * 6, row - 7], [middle + way * 50 - way * 6, row + 2]], colors.text, 3)
      brush.box(middle + way * 92 - 1.6, row - 17, 3.2, 20, colors.text)
    }
  }

  const paintHeads = (brush: Brush, time: number) => {
    brush.box(8, timeline, heads - 8, height - timeline - 34, colors.panel, [4, 0, 0, 0])
    brush.text(timecode(time), 20, timeline + 30, TEXT, 18, colors.head)
    const row = (label: string, at: number, h: number, isSound: boolean) => {
      brush.box(16, at, heads - 28, h, colors.track, 3)
      brush.box(24, at + h / 2 - 15, 38, 30, "#3A5E8C", 4)
      brush.text(label, 43, at + h / 2 + 7, BOLD, 18, "#ffffff", "center")
      if (isSound) {
        brush.text("M", 90, at + h / 2 + 6, TEXT, 17, colors.faint, "center")
        brush.text("S", 116, at + h / 2 + 6, TEXT, 17, colors.faint, "center")
      } else {
        brush.ring(102, at + h / 2, 9, colors.faint, 2)
        brush.circle(102, at + h / 2, 3.4, colors.faint)
      }
    }
    tracks.forEach(({ block }, index) => row(`V${tracks.length + 1 - index}`, block.bounds.y + 4, block.bounds.h - 8, false))
    row("V1", film.y, film.h, false)
    row("A1", sound.y, sound.h, true)
  }

  return {
    frame: { x: 0, y: 0, w: width, h: height },
    lines: tracks.map(({ block }) => {
      const boxes = block.words.map((word) => boxOf(word, block))
      const x = Math.min(...boxes.map((box) => box.x))
      return { x, y: block.bounds.y, w: Math.max(420, ...boxes.map((box) => box.x + box.w - x)), h: block.bounds.h }
    }),
    closest: isTall ? 680 : 900,
    picture: hasPicture ? screen : null,
    paint(brush, time, showPicture) {
      paintDesk(brush, width, height, isTall ? ["#3A3F4B", "#1D2027", "#08090C"] : ["#5C4B8A", "#2A2150", "#0B0820"])
      const radius = isTall ? 30 : 10
      brush.shadow(0, 0, width, height, radius, 50, 0.5)
      brush.box(0, 0, width, height, colors.back, radius)
      if (isTall) paintPhone(brush, time)
      else {
        paintDesktop(brush, time)
        brush.box(heads, timeline, width - heads - 8, height - timeline - 34, colors.panel)
        for (const { block } of tracks) brush.box(heads, block.bounds.y + 4, width - heads - 8, block.bounds.h - 8, colors.track)
        for (const track of [film, sound]) brush.box(heads, track.y, width - heads - 8, track.h, colors.track)
        paintHeads(brush, time)
        brush.text("Rendered", 20, height - 11, TEXT, 14, colors.faint)
      }
      paintScreen(brush, time, showPicture)
      paintRuler(brush, time)
      paintFilm(brush)
      paintSound(brush)
      paintClips(brush, time)
      paintHead(brush, time)
    },
  }
}
