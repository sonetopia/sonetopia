import { between, settle, type Rect } from "@/lib/fusion/camera"
import { caretOf, isCaretOn, setWords, typeBlock, type Block, type Brush, type Measure, type PlacedWord } from "@/lib/fusion/brush"
import { calendarIcon, magnifier, messengerIcon, notesIcon, spotifyIcon } from "@/lib/fusion/brands"
import type { Act, FilmLine } from "@/lib/fusion/film"
import { pick, pickWeighted, randomFrom } from "@/lib/fusion/random"
import { PHONE_BAR, clock, comingUp, fitSize, keyWord, paintDesk, paintPhoneBar } from "@/lib/fusion/scenes/parts"
import { shorten, type SceneSet, type Song } from "@/lib/fusion/scenes/scene"

/**
 * Apple Notes, on an iPhone or a Mac: the lines are a checklist that is ticked off as they are sung,
 * and someone draws on it with a finger.
 */

const FACE = 'Inter, -apple-system, "SF Pro Text", sans-serif'
const TEXT = `400 $ ${FACE}`
const BOLD = `600 $ ${FACE}`

const LIGHT = {
  page: "#FFFFFF",
  side: "#F1F0EE",
  list: "#FAFAF9",
  text: "#1C1C1E",
  faint: "#8A8A8E",
  edge: "#DCDCDE",
  yellow: "#E3A70A",
  chosen: "#FFDD7A",
  empty: "#C4C4C8",
}
const DARK: typeof LIGHT = {
  page: "#1C1C1E",
  side: "#2A2A2C",
  list: "#232325",
  text: "#F5F5F7",
  faint: "#98989F",
  edge: "#3A3A3D",
  yellow: "#FFD60A",
  chosen: "#8F6E12",
  empty: "#5B5B60",
}
const PENS = ["#FF3B30", "#0A84FF", "#FF9500", "#AF52DE"]
const OTHERS = [
  ["Groceries", "Milk, eggs, coffee, something sweet"],
  ["Things I never said", "1. Stay a little longer"],
  ["Melody idea", "hm hm hmm, hm, hmmm"],
  ["Places to go", "The sea, first of all"],
  ["Wifi password", "Ask the neighbours"],
  ["Dream, 3 AM", "There was a train and nobody on it"],
  ["Books", "The one with the blue cover"],
] as const

type Drawing = "circle" | "underline" | "none"
type Item = { line: FilmLine; block: Block; key: number; drawing: Drawing; pen: string; wobble: number }

/** A loop around a word, as a finger draws it: it does not close where it began. */
function loopAround({ x, y, w }: PlacedWord, size: number, wobble: number) {
  const [middle, centre] = [x + w / 2, y - size * 0.3]
  const [across, along] = [w / 2 + size * 0.3, size * 0.68]
  return Array.from({ length: 44 }, (_, index) => {
    const turn = -2.3 + (index / 43) * Math.PI * 2.16
    const grow = 0.96 + (index / 43) * 0.1 + Math.sin(turn * 2 + wobble) * 0.035
    return [middle + Math.cos(turn) * across * grow, centre + Math.sin(turn) * along * grow] as const
  })
}

/** A stroke below a word, and back again. */
function strokesBelow({ x, y, w }: PlacedWord, size: number, wobble: number) {
  return Array.from({ length: 30 }, (_, index) => {
    const t = index / 29
    const isBack = t > 0.55
    const part = isBack ? 1 - (t - 0.55) / 0.45 : t / 0.55
    return [
      x - size * 0.08 + (w + size * 0.16) * (isBack ? 0.14 + part * 0.86 : part),
      y + size * (isBack ? 0.29 : 0.19) + Math.sin(part * 5 + wobble) * size * 0.028,
    ] as const
  })
}

export function buildNotes(act: Act, song: Song, measure: Measure): SceneSet {
  const random = randomFrom(act.seed)
  const isTall = song.shape === "tall"
  const colors = random() < 0.4 ? DARK : LIGHT
  const pen = pick(random, PENS)
  const width = isTall ? 900 : 1600
  /** The folders and the list of notes that a Mac shows on the left. */
  const [folders, list] = isTall ? [0, 0] : [230, 340]
  const top = isTall ? PHONE_BAR + 92 : 64
  const column = isTall ? { x: 52, w: 796 } : { x: folders + list + 60, w: 920 }
  const size = isTall ? 66 : 56

  let y = top + (isTall ? 70 : 62)
  const dateAt = y - 22
  const title = shorten(measure, song.title || "New Note", BOLD, size * 1.16, column.w)
  const titleAt = y + size * 1.2
  if (!act.isTitle) y += size * 1.95
  let picture: Rect | null = null
  const pictureHeight = column.w * (isTall ? 1.08 : 0.5625)
  if (act.picture === "last") {
    picture = { x: column.x, y: y + 6, w: column.w, h: pictureHeight }
    y += pictureHeight + 50
  }
  const mark = size * 0.44
  /** How far the words are from the left: past the circles of the checklist. */
  const indent = act.isTitle ? 0 : mark * 2 + size * 0.36
  const items = act.lines.map((line, index): Item => {
    const isHeading = act.isTitle && index === 0
    const font = isHeading ? BOLD : TEXT
    const letters = isHeading ? size * 1.4 : size
    const room = column.w - indent
    const key = act.isTitle ? -1 : keyWord(line, random)
    const block = setWords(measure, line.words, {
      x: column.x + indent,
      y,
      width: room,
      font,
      size: fitSize(measure, line.words, font, letters, room),
      leading: 1.24,
    })
    y += block.bounds.h + size * (isHeading ? 0.2 : 0.42)
    // a loop around the first word would run into the circle of the checklist
    const drawing = key < 0 ? "none" : pickWeighted(random, ["circle", "underline", "none"] as const, (item) => (item !== "circle" ? 1 : key === 0 ? 0 : 2))
    return { line, block, key, drawing, pen, wobble: random() * 6 }
  })
  let cover: Rect | null = null
  if (act.picture === "next") {
    picture = { x: column.x, y: y + 16, w: column.w, h: pictureHeight }
    y += pictureHeight + 60
  } else if (act.isTitle && song.cover) {
    const side = isTall ? column.w * 0.8 : 340
    cover = { x: column.x, y: y + 24, w: side, h: side }
    y += side + 60
  }
  const bar = isTall ? 138 : 0
  const height = Math.max(isTall ? 1640 : 900, y + bar + 90)
  const dock = isTall ? 0 : 112
  const from = Math.floor(random() * OTHERS.length)
  const others = OTHERS.map((_, index) => OTHERS[(from + index) % OTHERS.length])

  const paintItem = (brush: Brush, { line, block, key, drawing, pen: ink, wobble }: Item, time: number) => {
    const there = act.isTitle ? 1 : settle(between(line.at - 0.24, line.at, time))
    if (there <= 0) return
    const done = act.isTitle ? 0 : between(line.until - 0.08, line.until + 0.2, time)
    if (!act.isTitle) {
      const [x, middle] = [column.x + mark, block.bounds.y + block.size * 0.62]
      brush.faded(there, () => brush.ring(x, middle, mark * (0.5 + there * 0.5), done > 0 ? colors.yellow : colors.empty, 3.6))
      if (done > 0) {
        brush.circle(x, middle, (mark + 1.5) * settle(done), colors.yellow)
        const tick = [[x - mark * 0.42, middle + mark * 0.04], [x - mark * 0.1, middle + mark * 0.38], [x + mark * 0.46, middle - mark * 0.34]] as const
        if (done > 0.4) brush.line(tick, colors === DARK ? "#1C1C1E" : "#FFFFFF", mark * 0.2)
      }
    }
    // what has been ticked off is a little lighter, though it can still be read
    typeBlock(brush, block, time, colors.text)
    if (done > 0) {
      brush.faded(done * 0.42, () => typeBlock(brush, block, time, colors.page))
    }
    const word = key >= 0 ? block.words[key] : null
    if (!word || drawing === "none") return
    // as soon as the word is there, and done before the next line takes over
    const drawn = between(word.to, Math.max(word.to + 0.12, Math.min(word.to + 0.42, line.until - 0.15)), time)
    if (drawn <= 0) return
    const points = drawing === "circle" ? loopAround(word, block.size, wobble) : strokesBelow(word, block.size, wobble)
    brush.line(points.slice(0, Math.max(2, Math.ceil(points.length * drawn))), ink, block.size * 0.085)
  }

  const paintNote = (brush: Brush, time: number) => {
    brush.text(`Today at ${clock(time)}`, column.x + column.w / 2, dateAt, TEXT, isTall ? 27 : 20, colors.faint, "center")
    if (!act.isTitle) brush.text(title, column.x, titleAt, BOLD, size * 1.16, colors.text)
    for (const item of items) paintItem(brush, item, time)
    const current = [...items].reverse().find(({ line }) => time >= line.at - 0.1) ?? items[0]
    if (isCaretOn(act.lines, time)) {
      const { x, y: foot } = caretOf(measure, current.block, time)
      brush.box(x + 3, foot - current.block.size * 0.84, 5, current.block.size * 1.08, colors.yellow, 2.5)
    }
    if (cover && song.cover) {
      const image = song.cover
      const there = settle(between(act.lines[0].typedTo, act.lines[0].typedTo + 0.5, time))
      brush.faded(there, () => brush.image(image, cover, 22))
    }
  }

  const paintPhone = (brush: Brush, time: number) => {
    brush.box(0, 0, width, top, colors.page, [30, 30, 0, 0])
    paintPhoneBar(brush, width, time, colors.text, BOLD)
    brush.box(width / 2 - 104, 13, 208, 46, "#000000", 23)
    const middle = PHONE_BAR + 48
    brush.line([[56, middle - 17], [39, middle], [56, middle + 17]], colors.yellow, 5.4)
    brush.text("Notes", 74, middle + 13, TEXT, 38, colors.yellow)
    // share, and more
    const share = width - 158
    brush.line([[share - 9, middle - 5], [share - 17, middle - 5], [share - 17, middle + 21], [share + 17, middle + 21], [share + 17, middle - 5], [share + 9, middle - 5]], colors.yellow, 4)
    brush.line([[share, middle + 9], [share, middle - 23]], colors.yellow, 4)
    brush.line([[share - 9, middle - 15], [share, middle - 24], [share + 9, middle - 15]], colors.yellow, 4)
    brush.ring(width - 66, middle, 22, colors.yellow, 4)
    for (const dot of [-9, 0, 9]) brush.circle(width - 66 + dot, middle, 3, colors.yellow)

    const foot = height - bar
    brush.box(0, foot, width, bar - 30, colors.page)
    brush.box(0, foot, width, 1.4, colors.edge)
    const at = foot + 50
    // checklist, camera, pen, new note
    brush.ring(96, at, 19, colors.yellow, 4)
    brush.line([[88, at + 1], [94, at + 8], [105, at - 7]], colors.yellow, 4)
    brush.frame(300, at - 16, 52, 36, colors.yellow, 4, 8)
    brush.ring(326, at + 2, 9.5, colors.yellow, 4)
    brush.ring(570, at, 21, colors.yellow, 4)
    brush.line([[570, at + 9], [570, at - 8]], colors.yellow, 5)
    brush.line([[564, at - 1], [570, at - 11], [576, at - 1]], colors.yellow, 4)
    brush.line([[812, at - 15], [786, at - 15], [786, at + 19], [820, at + 19], [820, at - 4]], colors.yellow, 4)
    brush.line([[802, at + 5], [828, at - 21]], colors.yellow, 5)
    brush.box(width / 2 - 130, height - 26, 260, 9, colors.text, 4.5)
  }

  const paintMac = (brush: Brush, time: number) => {
    brush.box(0, 0, folders, height, colors.side, [14, 0, 0, 14])
    ;["#FF5F57", "#FEBC2E", "#28C840"].forEach((light, index) => brush.circle(28 + index * 25, 30, 7.5, light))
    brush.text("iCloud", 24, 92, BOLD, 15, colors.faint)
    ;["All iCloud", "Notes", "Songs", "Recently Deleted"].forEach((name, index) => {
      const at = 108 + index * 42
      const isOpen = name === "Songs"
      if (isOpen) brush.box(12, at, folders - 24, 38, colors.chosen, 8)
      brush.frame(28, at + 12, 20, 15, colors.yellow, 2.4, 3)
      brush.text(name, 60, at + 26, TEXT, 18, colors.text)
      if (index < 3) brush.text(String([24, 15, 9][index]), folders - 26, at + 26, TEXT, 16, isOpen ? colors.text : colors.faint, "right")
    })

    brush.box(folders, 0, list, height, colors.list)
    brush.box(folders - 0.7, 0, 1.4, height, colors.edge)
    brush.box(folders + list - 0.7, 0, 1.4, height, colors.edge)
    brush.text("Songs", folders + 24, 38, BOLD, 21, colors.text)
    brush.text("9 notes", folders + 24, 56, TEXT, 13, colors.faint)
    const first = act.isTitle ? song.artist || "No additional text" : act.lines[0].text
    const rows = [[song.title || "New Note", first] as const, ...others]
    rows.forEach(([name, text], index) => {
      const at = 82 + index * 92
      if (at + 84 > height) return
      const isOpen = index === 0
      if (isOpen) brush.box(folders + 10, at, list - 20, 82, colors.chosen, 10)
      brush.text(shorten(measure, name, BOLD, 19, list - 60), folders + 26, at + 34, BOLD, 19, colors.text)
      const when = isOpen ? clock(time) : "Yesterday"
      brush.text(when, folders + 26, at + 61, TEXT, 16, colors.text)
      const start = measure(when, TEXT, 16) + 10
      brush.text(shorten(measure, text, TEXT, 16, list - 60 - start), folders + 26 + start, at + 61, TEXT, 16, isOpen ? colors.text : colors.faint)
      if (!isOpen) brush.box(folders + 26, at + 86, list - 52, 1.2, colors.edge)
    })

    // the tools above the note
    const left = folders + list
    brush.box(left, 0, width - left, top - 6, colors.page, [0, 14, 0, 0])
    brush.box(left, top - 7, width - left, 1.2, colors.edge)
    const middle = 30
    brush.line([[left + 50, middle - 9], [left + 34, middle - 9], [left + 34, middle + 11], [left + 54, middle + 11], [left + 54, middle - 2]], colors.faint, 2.4)
    brush.line([[left + 43, middle + 3], [left + 58, middle - 12]], colors.faint, 2.8)
    brush.text("Aa", left + 330, middle + 8, TEXT, 22, colors.faint)
    for (const row of [-8, 1, 10]) {
      brush.ring(left + 392, middle + row, 3, colors.yellow, 2)
      brush.box(left + 402, middle + row - 1, 18, 2.4, colors.yellow)
    }
    brush.frame(left + 452, middle - 10, 26, 21, colors.faint, 2.2, 3)
    brush.box(left + 452, middle - 1, 26, 2, colors.faint)
    brush.box(left + 464, middle - 10, 2, 21, colors.faint)
    brush.frame(left + 510, middle - 10, 26, 21, colors.faint, 2.2, 4)
    brush.line([[left + 513, middle + 8], [left + 521, middle - 1], [left + 527, middle + 5], [left + 533, middle]], colors.faint, 2.2)
    brush.frame(width - 226, middle - 16, 204, 33, colors.edge, 1.6, 8)
    magnifier(brush, width - 218, middle - 11, 22, colors.faint)
    brush.text("Search", width - 190, middle + 6, TEXT, 17, colors.faint)
  }

  const paintDock = (brush: Brush) => {
    const icon = 66
    const w = icon * 6 + 14 * 7
    const [x, at] = [(width - w) / 2, height + 24]
    if (!brush.sees(x, at, w, icon + 20)) return
    brush.box(x, at, w, icon + 20, "rgba(255,255,255,0.32)", 24)
    const spot = (index: number) => x + 14 + index * (icon + 14)
    notesIcon(brush, spot(0), at + 10, icon)
    messengerIcon(brush, "messages", spot(1), at + 10, icon)
    brush.box(spot(2), at + 10, icon, icon, "#ffffff", icon * 0.235)
    calendarIcon(brush, spot(2) + 7, at + 17, icon - 14)
    messengerIcon(brush, "whatsapp", spot(3), at + 10, icon)
    spotifyIcon(brush, spot(4), at + 10, icon)
    messengerIcon(brush, "telegram", spot(5), at + 10, icon)
    brush.circle(spot(0) + icon / 2, at + icon + 15, 2.6, "#ffffff")
  }

  /** The longest line decides for all of them, so the camera does not cut off the one before. */
  const right = Math.max(column.x + column.w * 0.72, ...items.map(({ block }) => block.bounds.x + block.bounds.w))

  return {
    frame: { x: 0, y: 0, w: width, h: height + dock },
    lines: items.map(({ block }) => ({ x: column.x, y: block.bounds.y, w: right - column.x, h: block.bounds.h })),
    closest: isTall ? 660 : 900,
    picture,
    paint(brush, time, showPicture) {
      paintDesk(brush, width, height, isTall ? ["#FFE9A8", "#E8B53A", "#5A3D08"] : ["#FFC36B", "#D9608A", "#2A1B5E"])
      const radius = isTall ? 30 : 14
      brush.shadow(0, 0, width, height, radius, 50, 0.45)
      brush.box(0, 0, width, height, colors.page, radius)
      paintNote(brush, time)
      if (picture) {
        const coming = act.picture === "last" ? { box: picture, there: 1 } : comingUp(act, picture, time)
        if (coming) brush.faded(coming.there, () => showPicture(coming.box, 22))
      }
      if (isTall) paintPhone(brush, time)
      else {
        paintMac(brush, time)
        paintDock(brush)
      }
    },
  }
}
