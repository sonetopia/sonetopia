import { between, settle, type Rect } from "@/lib/fusion/camera"
import {
  caretOf,
  isCaretOn,
  setWords,
  typeBlock,
  type Block,
  type Brush,
  type Measure,
} from "@/lib/fusion/brush"
import { wordIcon } from "@/lib/fusion/brands"
import type { Act, FilmLine } from "@/lib/fusion/film"
import { pick, pickWeighted, randomFrom } from "@/lib/fusion/random"
import { RIBBON, STATUS, TABS, TITLE_BAR, UI, UI_BOLD, paintHandles, paintOfficeBar } from "@/lib/fusion/scenes/office"
import { comingUp, keyWord, paintDesk } from "@/lib/fusion/scenes/parts"
import { SANS_UI, shorten, type SceneSet, type Song } from "@/lib/fusion/scenes/scene"

/** Microsoft Word: the lyrics are typed into a document, and one word of a line is made to stand out. */

const BLUE = "#2B579A"

/** The faces a document is written in, with the name the ribbon shows. Word's own one is rather plain. */
const FACES = [
  { name: "Playfair Display", family: '"Playfair Display", Georgia, serif', leading: 1.2 },
  { name: "EB Garamond", family: '"EB Garamond", Garamond, Georgia, serif', leading: 1.12 },
  { name: "Plus Jakarta Sans", family: '"Plus Jakarta Sans", "Segoe UI", sans-serif', leading: 1.22 },
] as const

const LIGHT = {
  ribbon: "#F3F2F1",
  edge: "#D2D0CE",
  ink: "#323130",
  faint: "#605E5C",
  field: "#FFFFFF",
  pressed: "#C8C6C4",
  desk: "#E1DFDD",
  page: "#FFFFFF",
  text: "#111111",
  second: "#5A5A5A",
  marker: "#FFF200",
  red: "#D4281C",
  heading: "#2F5496",
}
const DARK: typeof LIGHT = {
  ribbon: "#2B2B2B",
  edge: "#454545",
  ink: "#EDEDED",
  faint: "#ABABAB",
  field: "#1F1F1F",
  pressed: "#565656",
  desk: "#121212",
  page: "#262626",
  text: "#F5F5F5",
  second: "#B4B4B4",
  marker: "#8A7A00",
  red: "#FF7A6E",
  heading: "#8AB4F8",
}

const CHROME = TITLE_BAR + TABS + RIBBON
const TASKBAR = 60
const TAB_NAMES = ["File", "Home", "Insert", "Draw", "Design", "Layout", "References", "Mailings", "Review", "View", "Help"]

type Emphasis = "none" | "bold" | "italic" | "underline" | "red" | "marker"
type Written = { line: FilmLine; block: Block; emphasis: Emphasis; key: number; misspelt: number }

export function buildWord(act: Act, song: Song, measure: Measure): SceneSet {
  const random = randomFrom(act.seed)
  const isTall = song.shape === "tall"
  const colors = random() < 0.3 ? DARK : LIGHT
  const face = pick(random, FACES)
  const width = isTall ? 900 : 1600
  const page = isTall ? { x: 36, w: 828, pad: 66 } : { x: 340, w: 920, pad: 96 }
  const column = { x: page.x + page.pad, w: page.w - page.pad * 2 }
  const size = isTall ? 80 : 68
  const pageTop = CHROME + 34
  const isCentred = act.isTitle || random() < 0.25

  let y = pageTop + 64
  // a tall page has room for a heading, unless there is a picture at the top
  const heading = !isTall || act.isTitle || act.picture === "last" ? null : { y: y + size * 0.62, size: size * 0.72 }
  if (heading) y += size * 1.05
  let picture: Rect | null = null
  const pictureHeight = column.w * (isTall ? 1.12 : 0.56)
  if (act.picture === "last") {
    picture = { x: column.x, y, w: column.w, h: pictureHeight }
    y += pictureHeight + 36
  }
  const written = act.lines.map((line, index): Written => {
    const key = keyWord(line, random)
    const emphasis: Emphasis =
      act.isTitle || key < 0
        ? "none"
        : pickWeighted(random, ["marker", "bold", "underline", "red", "italic", "none"] as const, (item) =>
            item === "marker" || item === "bold" ? 2 : 1
          )
    const misspelt = !act.isTitle && random() < 0.4 ? Math.floor(random() * line.words.length) : -1
    const isHeading = act.isTitle && index === 0
    const font = `${isHeading ? 700 : 500} $ ${face.family}`
    const strong = `${emphasis === "italic" ? "italic 500" : "700"} $ ${face.family}`
    const isStrong = emphasis === "bold" || emphasis === "red" || emphasis === "italic"
    const block = setWords(measure, line.words, {
      x: column.x,
      y,
      width: column.w,
      font,
      size: act.isTitle ? (isHeading ? size * 1.2 : size * 0.62) : size,
      leading: face.leading,
      align: isCentred ? "center" : "left",
      fontOf: (word) => (isStrong && word === key ? strong : font),
    })
    y += block.bounds.h + size * 0.3
    return { line, block, emphasis, key, misspelt }
  })
  let cover: Rect | null = null
  if (act.picture === "next") {
    picture = { x: column.x, y: y + 14, w: column.w, h: pictureHeight }
    y += pictureHeight + 50
  } else if (act.isTitle && song.cover) {
    const side = column.w * 0.56
    cover = { x: column.x + (column.w - side) / 2, y: y + 14, w: side, h: side }
    y += side + 50
  }
  const height = Math.max(isTall ? 1600 : 940, y + 120)
  const name = shorten(measure, `${song.title || "Document1"} - Word`, UI, 19, width * 0.44)
  const headingText = heading ? shorten(measure, song.title, `400 $ ${face.family}`, heading.size, column.w) : ""
  const total = act.lines.flatMap((line) => line.words)

  /** What is being written, which the buttons in the ribbon follow. */
  const emphasisAt = (time: number) => {
    const now = written.find(({ line, key }) => key >= 0 && time >= line.words[key].from && time < line.words[key].to + 0.12)
    return now?.emphasis ?? "none"
  }

  const paintRibbon = (brush: Brush, emphasis: Emphasis) => {
    const top = TITLE_BAR + TABS
    if (!brush.sees(0, top, width, RIBBON)) return
    brush.box(0, top, width, RIBBON, colors.ribbon)
    brush.box(0, top + RIBBON - 1.5, width, 1.5, colors.edge)
    const group = (label: string, from: number, to: number) => {
      brush.text(label, (from + to) / 2, top + RIBBON - 9, UI, 13, colors.faint, "center")
      brush.box(to, top + 10, 1.2, RIBBON - 20, colors.edge)
    }
    // clipboard
    brush.frame(28, top + 16, 28, 36, "#C98A2B", 3, 3)
    brush.box(35, top + 11, 14, 9, colors.faint, 2)
    brush.box(38, top + 28, 24, 28, colors.field, 1)
    brush.frame(38, top + 28, 24, 28, colors.faint, 1.6, 1)
    brush.text("Paste", 44, top + 80, UI, 15, colors.ink, "center")
    brush.frame(80, top + 16, 12, 15, colors.faint, 1.6, 1)
    brush.frame(85, top + 21, 12, 15, colors.faint, 1.6, 1)
    brush.line([[82, top + 66], [94, top + 52]], "#C98A2B", 4)
    group("Clipboard", 8, 112)
    // font
    brush.box(124, top + 14, 168, 30, colors.field)
    brush.frame(124, top + 14, 168, 30, colors.edge, 1.4)
    brush.text(face.name, 132, top + 35, UI, 17, colors.ink)
    brush.box(298, top + 14, 56, 30, colors.field)
    brush.frame(298, top + 14, 56, 30, colors.edge, 1.4)
    brush.text(act.isTitle ? "48" : "36", 306, top + 35, UI, 17, colors.ink)
    const buttons: [string, string, Emphasis][] = [
      ["B", `700 $ ${SANS_UI}`, "bold"],
      ["I", 'italic 400 $ Georgia, "Times New Roman", serif', "italic"],
      ["U", UI, "underline"],
    ]
    buttons.forEach(([letter, font, what], index) => {
      const x = 126 + index * 36
      if (emphasis === what || (what === "bold" && emphasis === "red")) brush.box(x, top + 52, 32, 32, colors.pressed, 3)
      brush.text(letter, x + 16, top + 75, font, 20, colors.ink, "center")
      if (what === "underline") brush.box(x + 9, top + 78, 14, 1.8, colors.ink)
    })
    brush.text("ab", 250, top + 74, UI, 17, colors.ink, "center")
    brush.box(238, top + 67, 24, 1.6, colors.ink)
    if (emphasis === "marker") brush.box(270, top + 52, 34, 32, colors.pressed, 3)
    brush.line([[281, top + 70], [292, top + 57]], colors.faint, 5)
    brush.box(276, top + 76, 22, 6, "#FFF200")
    if (emphasis === "red") brush.box(310, top + 52, 34, 32, colors.pressed, 3)
    brush.text("A", 327, top + 73, UI_BOLD, 19, colors.ink, "center")
    brush.box(316, top + 76, 22, 6, "#D4281C")
    group("Font", 116, 364)
    // paragraph
    for (let list = 0; list < 3; list += 1) {
      const x = 380 + list * 40
      for (let row = 0; row < 3; row += 1) {
        brush.box(x, top + 18 + row * 9, 4, 4, list === 1 ? BLUE : colors.faint)
        brush.box(x + 8, top + 19 + row * 9, 18, 2.2, colors.ink)
      }
    }
    for (let align = 0; align < 4; align += 1) {
      const x = 376 + align * 36
      if ((align === 1) === isCentred && align < 2) brush.box(x - 3, top + 52, 32, 32, colors.pressed, 3)
      for (let row = 0; row < 4; row += 1) {
        const w = row % 2 === 0 || align === 3 ? 22 : 14
        const shift = align === 1 ? (22 - w) / 2 : align === 2 ? 22 - w : 0
        brush.box(x + 2 + shift, top + 59 + row * 5.5, w, 2.2, colors.ink)
      }
    }
    group("Paragraph", 368, 530)
    // styles, as many as there is room for
    const styles: [string, string, number, string][] = [
      ["Normal", `400 $ ${face.family}`, 20, colors.ink],
      ["No Spacing", `400 $ ${face.family}`, 20, colors.ink],
      ["Heading 1", `400 $ ${face.family}`, 24, colors.heading],
      ["Heading 2", `400 $ ${face.family}`, 21, colors.heading],
      ["Title", `400 $ ${face.family}`, 30, colors.ink],
      ["Subtitle", `400 $ ${face.family}`, 20, colors.faint],
      ["Emphasis", `italic 400 $ ${face.family}`, 20, colors.ink],
      ["Strong", `700 $ ${face.family}`, 20, colors.ink],
    ]
    const room = isTall ? width - 8 : width - 150
    const open = act.isTitle ? "Title" : "Normal"
    let x = 542
    for (const [label, font, letters, ink] of styles) {
      if (x + 106 > room) break
      brush.box(x, top + 12, 104, 74, colors.field)
      brush.frame(x, top + 12, 104, 74, label === open ? "#6D9BD9" : colors.edge, label === open ? 3 : 1.2)
      brush.text(label === "Title" ? "AaB" : "AaBbCc", x + 52, top + 50, font, letters, ink, "center")
      brush.text(label, x + 52, top + 76, UI, 13, colors.ink, "center")
      x += 110
    }
    group("Styles", 534, room)
    if (!isTall) {
      ;["Find", "Replace", "Select"].forEach((label, index) => brush.text(label, width - 116, top + 32 + index * 25, UI, 15, colors.ink))
      brush.text("Editing", width - 72, top + RIBBON - 9, UI, 13, colors.faint, "center")
    }
  }

  const paintLine = (brush: Brush, { line, block, emphasis, key, misspelt }: Written, time: number) => {
    if (time < line.at) return
    const word = key >= 0 ? block.words[key] : null
    if (word && emphasis === "marker") {
      // drawn along with the mouse, once the line is there
      const swept = settle(between(line.typedTo + 0.05, line.typedTo + 0.45, time))
      brush.box(word.x - 3, word.y - block.size * 0.82, (word.w + 6) * swept, block.size * 1.08, colors.marker)
    }
    const isSubtitle = act.isTitle && block.size < size
    typeBlock(brush, block, time, (index) =>
      emphasis === "red" && index === key ? colors.red : isSubtitle ? colors.second : colors.text
    )
    if (word && emphasis === "underline") {
      const written = between(word.from, word.to, time)
      brush.box(word.x, word.y + block.size * 0.1, word.w * written, block.size * 0.055, colors.text)
    }
    const wrong = misspelt >= 0 ? block.words[misspelt] : null
    if (wrong && time > wrong.to + 0.25) {
      const step = block.size * 0.07
      const top = wrong.y + block.size * 0.17
      const points = Array.from(
        { length: Math.max(2, Math.floor(wrong.w / step)) },
        (_, index) => [wrong.x + index * step, top + (index % 2) * step * 0.75] as const
      )
      brush.line(points, "#E3352B", block.size * 0.03)
    }
  }

  return {
    frame: { x: 0, y: 0, w: width, h: height + (isTall ? 0 : TASKBAR) },
    lines: written.map(({ block }) => ({ ...block.bounds, x: Math.min(block.bounds.x, column.x + column.w * 0.1), w: Math.max(block.bounds.w, column.w * 0.72) })),
    closest: isTall ? 640 : 980,
    picture,
    paint(brush, time, showPicture) {
      const { region } = brush
      paintDesk(brush, width, height, ["#5AA9F5", "#1E6FD9", "#071B4A"])
      brush.shadow(0, 0, width, height, 0, 60, 0.5)
      brush.box(0, CHROME, width, height - CHROME, colors.desk)
      brush.shadow(page.x, pageTop, page.w, height - pageTop - STATUS - 10, 0, 10, 0.22)
      brush.box(page.x, pageTop, page.w, height - pageTop - STATUS, colors.page)

      if (picture && act.picture === "last") {
        showPicture(picture, 0)
        // it has just been put there, so it is still selected
        const selected = 1 - between(act.lines[0].at + 0.5, act.lines[0].at + 0.7, time)
        brush.faded(selected, () => paintHandles(brush, picture, colors.faint))
      }
      if (picture && act.picture === "next") {
        const next = comingUp(act, picture, time)
        if (next) {
          brush.faded(next.there, () => showPicture(next.box, 0))
          paintHandles(brush, next.box, colors.faint)
        }
      }
      if (cover && song.cover) {
        const image = song.cover
        const there = settle(between(act.lines[0].typedTo, act.lines[0].typedTo + 0.5, time))
        brush.faded(there, () => brush.image(image, cover))
      }
      if (heading) {
        const [x, align] = isCentred ? ([column.x + column.w / 2, "center"] as const) : ([column.x, "left"] as const)
        brush.text(headingText, x, heading.y, `400 $ ${face.family}`, heading.size, colors.heading, align)
      }
      for (const item of written) paintLine(brush, item, time)
      const current = [...written].reverse().find(({ line }) => time >= line.at - 0.15) ?? written[0]
      if (current && isCaretOn(act.lines, time)) {
        const { x, y: foot } = caretOf(measure, current.block, time)
        brush.box(x + 2, foot - current.block.size * 0.82, 3.4, current.block.size * 1.06, colors.text)
      }

      paintOfficeBar(brush, measure, width, {
        name,
        tabs: TAB_NAMES,
        color: BLUE,
        paper: colors.ribbon,
        ink: colors === DARK ? "#8AB4F8" : BLUE,
        icon: wordIcon,
      })
      paintRibbon(brush, emphasisAt(time))
      brush.box(0, height - STATUS, width, STATUS, BLUE)
      const count = total.filter((word) => !word.glued && time >= word.to).length
      brush.text(`Page 1 of 1     ${count} ${count === 1 ? "word" : "words"}`, 16, height - 9, UI, 15, "#ffffff")
      brush.box(width - 210, height - 16, 130, 2, "rgba(255,255,255,0.7)")
      brush.box(width - 148, height - 22, 6, 14, "#ffffff", 1)
      brush.text("100%", width - 60, height - 9, UI, 15, "#ffffff")

      if (!isTall && brush.sees(region.x, height, region.w, TASKBAR)) {
        brush.box(region.x, height, region.w, TASKBAR, "#E8EEF7")
        const start = width / 2 - 110
        for (const [dx, dy] of [[0, 0], [14, 0], [0, 14], [14, 14]]) {
          brush.box(start + dx, height + 17 + dy, 12.5, 12.5, "#0A78D4", 1.5)
        }
        brush.ring(start + 72, height + 28, 9, "#333333", 2.4)
        brush.line([[start + 79, height + 35], [start + 85, height + 41]], "#333333", 2.8)
        wordIcon(brush, start + 118, height + 13, 34)
        brush.box(start + 125, height + 52, 20, 4, "#0A78D4", 2)
      }
    },
  }
}
