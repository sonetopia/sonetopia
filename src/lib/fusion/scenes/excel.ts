import { type Rect } from "@/lib/fusion/camera"
import { caretOf, setWords, typeBlock, writtenPart, type Block, type Brush, type Measure } from "@/lib/fusion/brush"
import { excelIcon } from "@/lib/fusion/brands"
import type { Act, FilmLine, Word } from "@/lib/fusion/film"
import { pick, randomFrom } from "@/lib/fusion/random"
import { RIBBON, STATUS, TABS, TITLE_BAR, UI, UI_BOLD, paintHandles, paintOfficeBar } from "@/lib/fusion/scenes/office"
import { clock, comingUp, fitSize, paintDesk } from "@/lib/fusion/scenes/parts"
import { SANS_UI, boundsOf, shorten, type SceneSet, type Song } from "@/lib/fusion/scenes/scene"

/** Microsoft Excel: a table with the time of every line, and one word per cell. */

const CELL = '500 $ "Plus Jakarta Sans", "Segoe UI", sans-serif'
const HEAD = '700 $ "Plus Jakarta Sans", "Segoe UI", sans-serif'
const GREEN = "#107C41"
const TAB_NAMES = ["File", "Home", "Insert", "Draw", "Page Layout", "Formulas", "Data", "Review", "View", "Help"]

/** Colours of a table: its heading, and every other line. */
const TABLES = [
  { head: "#107C41", band: "#E2F0E5" },
  { head: "#1F6FB8", band: "#DDEBF7" },
  { head: "#C55A11", band: "#FBE5D6" },
  { head: "#7030A0", band: "#EBDFF3" },
] as const

const FORMULA = 46
const LETTERS = 38
const CHROME = TITLE_BAR + TABS + RIBBON + FORMULA + LETTERS
const ROW_NUMBERS = 62
const SHEETS = 44
/** Languages without spaces get a few letters in a cell. */
const MOST_GLUED = 3

type Cell = { line: number; row: number; column: number; block: Block; words: Word[]; box: Rect }

function cellsOf(line: FilmLine): Word[][] {
  const cells: Word[][] = []
  for (const word of line.words) {
    const last = cells[cells.length - 1]
    if (word.glued && last && last.length < MOST_GLUED) last.push(word)
    else cells.push([word])
  }
  return cells
}

export function buildExcel(act: Act, song: Song, measure: Measure): SceneSet {
  const random = randomFrom(act.seed)
  const isTall = song.shape === "tall"
  const table = pick(random, TABLES)
  const width = isTall ? 900 : 1600
  const pad = isTall ? 20 : 22
  const labels = act.isTitle ? ["Title", "Artist"] : act.lines.map((line) => clock(line.at))
  const headings = act.isTitle ? ["Song", "Value"] : ["Time", "Lyrics"]
  const groups = act.lines.map(cellsOf)

  // the times are smaller than the words, which need the room
  const small = isTall ? 40 : 38
  const labelWidth = Math.max(...labels.map((label) => measure(label, CELL, small)), measure(headings[0], HEAD, small) + 42) + pad * 2
  const room = width - ROW_NUMBERS - labelWidth - (isTall ? 20 : 260)
  const everyWord = act.lines.flatMap((line) => line.words)
  const blockOf = (words: Word[], x: number, y: number, letters: number) =>
    setWords(measure, words, { x, y, width: Infinity, font: CELL, size: letters, leading: 1.2 })
  /** As many words next to each other as there is room for. */
  const columnsAt = (letters: number) => {
    const across = groups.map((group) => group.map((words) => blockOf(words, 0, 0, letters).bounds.w + pad * 2))
    for (let many = isTall ? 3 : 5; ; many -= 1) {
      const widths = Array.from({ length: many }, (_, column) =>
        Math.max(
          // the first one has a heading, with a button next to it
          column === 0 ? measure(headings[1], HEAD, letters * 0.86) + pad + 54 : isTall ? 130 : 150,
          ...across.flatMap((group) => group.filter((_w, index) => index % many === column))
        )
      )
      if (many === 1 || widths.reduce((sum, w) => sum + w, 0) <= room) return widths
    }
  }
  // rather a little smaller than all words below each other
  const sizes = (isTall ? [62, 56, 50, 45] : [58, 52, 47]).map((letters) => fitSize(measure, everyWord, CELL, letters, room - pad * 2))
  const size = sizes.find((letters) => columnsAt(letters).length >= (isTall ? 2 : 4)) ?? sizes[sizes.length - 1]
  const columns = columnsAt(size)
  const count = columns.length
  const left = (column: number) =>
    ROW_NUMBERS + (column > 0 ? labelWidth : 0) + columns.slice(0, Math.max(0, column - 1)).reduce((sum, w) => sum + w, 0)
  const tableWidth = left(count + 1) - ROW_NUMBERS

  const tall = size * 1.62
  let y = CHROME
  let picture: Rect | null = null
  const pictureWidth = isTall ? 760 : 860
  const pictureHeight = pictureWidth * (isTall ? 1.08 : 0.5625)
  const plain = 50
  /** Where every row of the sheet starts; the ones without words are lower. */
  const rows: { y: number; h: number }[] = []
  const addRow = (h: number) => {
    rows.push({ y, h })
    y += h
    return rows.length - 1
  }
  const addPlain = (space: number) => {
    const until = y + space
    while (y < until) addRow(plain)
  }
  if (act.picture === "last") {
    picture = { x: ROW_NUMBERS + 34, y: y + 24, w: pictureWidth, h: pictureHeight }
    addPlain(pictureHeight + 48)
  }
  const headRow = addRow(tall)
  const cells: Cell[] = []
  const firstRows: number[] = []
  groups.forEach((group, line) => {
    firstRows.push(rows.length)
    for (let from = 0; from < group.length; from += count) {
      const row = addRow(tall)
      group.slice(from, from + count).forEach((words, index) => {
        const box = { x: left(index + 1), y: rows[row].y, w: columns[index], h: tall }
        cells.push({ line, row, column: index + 1, words, box, block: blockOf(words, box.x + pad, box.y + (tall - size * 1.2) / 2, size) })
      })
    }
  })
  const totalRow = addRow(tall)
  if (act.picture === "next") {
    picture = { x: ROW_NUMBERS + 34, y: y + 24, w: pictureWidth, h: pictureHeight }
    addPlain(pictureHeight + 60)
  }
  while (y < (isTall ? 1580 : 960)) addRow(plain)
  const height = y + SHEETS + STATUS
  const bottom = y
  const name = shorten(measure, `${song.title || "Book1"} - Excel`, UI, 19, width * 0.44)

  /** The column letters, on past the table to the edge of the window. */
  const edges = [ROW_NUMBERS, ...Array.from({ length: count + 1 }, (_, column) => left(column + 1))]
  while (edges[edges.length - 1] < width) edges.push(Math.min(width, edges[edges.length - 1] + 150))

  const isWritten = (cell: Cell, time: number) => time >= cell.words[cell.words.length - 1].to
  const currentAt = (time: number) => cells.filter((cell) => time >= cell.words[0].from - 0.04).pop() ?? cells[0]

  const paintRibbon = (brush: Brush) => {
    const top = TITLE_BAR + TABS
    if (!brush.sees(0, top, width, RIBBON)) return
    const [ink, faint, edge] = ["#323130", "#605E5C", "#D2D0CE"]
    brush.box(0, top, width, RIBBON, "#F3F2F1")
    const group = (label: string, from: number, to: number) => {
      brush.text(label, (from + to) / 2, top + RIBBON - 9, UI, 13, faint, "center")
      brush.box(to, top + 10, 1.2, RIBBON - 20, edge)
    }
    brush.box(14, top + 14, 190, 30, "#ffffff")
    brush.frame(14, top + 14, 190, 30, edge, 1.4)
    brush.text("Plus Jakarta Sans", 22, top + 35, UI, 17, ink)
    brush.box(210, top + 14, 50, 30, "#ffffff")
    brush.frame(210, top + 14, 50, 30, edge, 1.4)
    brush.text("36", 218, top + 35, UI, 17, ink)
    brush.text("B", 32, top + 75, `700 $ ${SANS_UI}`, 20, ink, "center")
    brush.text("I", 66, top + 75, 'italic 400 $ Georgia, "Times New Roman", serif', 20, ink, "center")
    brush.text("U", 100, top + 75, UI, 20, ink, "center")
    brush.box(93, top + 78, 14, 1.8, ink)
    brush.frame(124, top + 58, 20, 20, faint, 1.6)
    brush.line([[134, top + 58], [134, top + 78]], faint, 1.4)
    brush.line([[166, top + 62], [176, top + 70], [184, top + 62]], faint, 3)
    brush.box(164, top + 76, 22, 6, table.head)
    brush.text("A", 214, top + 73, UI_BOLD, 19, ink, "center")
    brush.box(203, top + 76, 22, 6, "#D4281C")
    group("Font", 4, 270)
    for (let row = 0; row < 2; row += 1) {
      for (let align = 0; align < 3; align += 1) {
        for (let bar = 0; bar < 3; bar += 1) brush.box(286 + align * 38, top + 20 + row * 36 + bar * 7, bar === 1 ? 15 : 23, 2.4, ink)
      }
    }
    brush.text("Merge", 398, top + 34, UI, 15, ink)
    brush.text("Wrap", 398, top + 70, UI, 15, ink)
    group("Alignment", 274, 452)
    brush.box(464, top + 14, 128, 30, "#ffffff")
    brush.frame(464, top + 14, 128, 30, edge, 1.4)
    brush.text("General", 472, top + 35, UI, 17, ink)
    ;["$", "%", ",", ".0"].forEach((sign, index) => brush.text(sign, 480 + index * 32, top + 75, UI, 19, ink, "center"))
    group("Number", 456, 604)
    ;(
      [
        ["Normal", "#ffffff", ink],
        ["Bad", "#FFC7CE", "#9C0006"],
        ["Good", "#C6EFCE", "#006100"],
        ["Neutral", "#FFEB9C", "#9C5700"],
      ] as const
    ).forEach(([label, paper, text], index) => {
      const [x, at] = [618 + (index % 2) * 134, top + 14 + Math.floor(index / 2) * 38]
      brush.box(x, at, 126, 32, paper)
      brush.frame(x, at, 126, 32, edge, 1.2)
      brush.text(label, x + 10, at + 22, UI, 17, text)
    })
    group("Styles", 608, 890)
    if (isTall) return
    ;["Insert", "Delete", "Format"].forEach((label, index) => {
      brush.frame(912, top + 18 + index * 24, 16, 14, GREEN, 1.8)
      brush.text(label, 938, top + 31 + index * 24, UI, 15, ink)
    })
    group("Cells", 896, 1010)
    brush.text("Σ", 1042, top + 48, UI_BOLD, 34, ink, "center")
    brush.text("AutoSum", 1042, top + 76, UI, 14, ink, "center")
    brush.line([[1100, top + 24], [1126, top + 24], [1116, top + 38], [1116, top + 52], [1110, top + 48], [1110, top + 38], [1100, top + 24]], ink, 2)
    brush.text("Sort & Filter", 1113, top + 76, UI, 14, ink, "center")
    group("Editing", 1014, 1180)
  }

  const paintFormula = (brush: Brush, current: Cell, time: number) => {
    const top = TITLE_BAR + TABS + RIBBON
    brush.box(0, top, width, FORMULA, "#ffffff")
    brush.box(0, top + FORMULA - 1.4, width, 1.4, "#D2D0CE")
    const address = `${String.fromCharCode(65 + current.column)}${current.row + 1}`
    brush.text(address, 58, top + 31, UI, 21, "#201F1E", "center")
    brush.box(116, top + 6, 1.4, FORMULA - 12, "#D2D0CE")
    brush.text("fx", 144, top + 31, 'italic 400 $ Georgia, "Times New Roman", serif', 22, "#605E5C", "center")
    brush.box(172, top + 6, 1.4, FORMULA - 12, "#D2D0CE")
    const text = current.words.map((word) => writtenPart(word, time)).join("")
    brush.text(text, 186, top + 32, UI, 23, "#201F1E")
  }

  const paintEdges = (brush: Brush, current: Cell) => {
    const top = CHROME - LETTERS
    brush.box(0, top, width, LETTERS, "#EFEFEF")
    edges.slice(1).forEach((edge, index) => {
      const from = edges[index]
      const isOn = index === current.column
      if (isOn) brush.box(from, top, edge - from, LETTERS, "#CAEAD8")
      brush.text(String.fromCharCode(65 + index), (from + edge) / 2, top + 27, isOn ? UI_BOLD : UI, 21, isOn ? GREEN : "#444444", "center")
      brush.box(edge - 0.8, top + 4, 1.2, LETTERS - 8, "#C4C4C4")
      if (isOn) brush.box(from, CHROME - 3.4, edge - from, 3.4, GREEN)
    })
    brush.box(0, CHROME, ROW_NUMBERS, bottom - CHROME, "#EFEFEF")
    rows.forEach((row, index) => {
      if (!brush.sees(0, row.y, ROW_NUMBERS, row.h)) return
      const isOn = index === current.row
      if (isOn) brush.box(0, row.y, ROW_NUMBERS, row.h, "#CAEAD8")
      brush.text(String(index + 1), ROW_NUMBERS / 2, row.y + row.h / 2 + 7, isOn ? UI_BOLD : UI, 20, isOn ? GREEN : "#444444", "center")
      brush.box(6, row.y + row.h - 0.8, ROW_NUMBERS - 12, 1.2, "#C4C4C4")
      if (isOn) brush.box(ROW_NUMBERS - 3.4, row.y, 3.4, row.h, GREEN)
    })
    brush.box(0, top, ROW_NUMBERS, LETTERS, "#EFEFEF")
    brush.line([[ROW_NUMBERS - 12, top + LETTERS - 8], [ROW_NUMBERS - 32, top + LETTERS - 8], [ROW_NUMBERS - 12, top + 10], [ROW_NUMBERS - 12, top + LETTERS - 8]], "#B5B5B5", 3)
  }

  const paintSheet = (brush: Brush, current: Cell, time: number) => {
    brush.box(ROW_NUMBERS, CHROME, width - ROW_NUMBERS, bottom - CHROME, "#ffffff")
    const last = rows[totalRow]
    firstRows.forEach((from, line) => {
      const until = firstRows[line + 1] ?? totalRow
      if (line % 2 === 0) brush.box(ROW_NUMBERS, rows[from].y, tableWidth, rows[until].y - rows[from].y, table.band)
    })
    brush.box(ROW_NUMBERS, rows[headRow].y, tableWidth, tall, table.head)
    // the grid
    for (const row of rows) brush.box(ROW_NUMBERS, row.y + row.h - 0.7, width - ROW_NUMBERS, 1.4, "#D9D9D9")
    for (const edge of edges.slice(1)) brush.box(edge - 0.7, CHROME, 1.4, bottom - CHROME, "#D9D9D9")

    const foot = (row: { y: number }) => row.y + (tall - size * 1.2) / 2 + size * 0.94
    headings.forEach((heading, index) => {
      const x = left(index)
      brush.text(heading, x + pad, foot(rows[headRow]), HEAD, index === 0 ? small : size * 0.86, "#ffffff")
      const at = x + (index === 0 ? labelWidth : columns[0]) - 38
      brush.box(at, rows[headRow].y + tall - 42, 28, 28, "#ffffff", 4)
      brush.line([[at + 8, rows[headRow].y + tall - 32], [at + 14, rows[headRow].y + tall - 24], [at + 20, rows[headRow].y + tall - 32]], table.head, 3.4)
    })
    act.lines.forEach((line, index) => {
      if (time < line.at - 0.05) return
      brush.text(labels[index], ROW_NUMBERS + pad, foot(rows[firstRows[index]]), CELL, small, "#6B6B6B")
    })
    for (const cell of cells) typeBlock(brush, cell.block, time, "#1B1B1B")
    // the words so far, counted
    brush.box(ROW_NUMBERS, last.y, tableWidth, 3, table.head)
    brush.text("Total", ROW_NUMBERS + pad, foot(last), HEAD, small, table.head)
    brush.text(String(cells.filter((cell) => isWritten(cell, time)).length), left(1) + pad, foot(last), HEAD, size, table.head)

    // the cell that is being written in
    const { box, block, words } = current
    brush.frame(box.x, box.y, box.w, box.h, GREEN, 5)
    brush.box(box.x + box.w - 7, box.y + box.h - 7, 14, 14, "#ffffff")
    brush.box(box.x + box.w - 5, box.y + box.h - 5, 11, 11, GREEN)
    if (time >= words[0].from && !isWritten(current, time)) {
      const caret = caretOf(measure, block, time)
      brush.box(caret.x + 2, caret.y - size * 0.84, 3.2, size * 1.08, "#1B1B1B")
    }
  }

  return {
    frame: { x: 0, y: 0, w: width, h: height },
    lines: act.lines.map((_, line) => {
      const box = boundsOf(cells.filter((cell) => cell.line === line).map((cell) => cell.box))
      return { ...box, w: Math.max(box.w, 420) }
    }),
    closest: isTall ? 680 : 860,
    picture,
    paint(brush, time, showPicture) {
      const current = currentAt(time)
      paintDesk(brush, width, height, ["#8FD3A8", "#2E8B57", "#0A2E1C"])
      brush.shadow(0, 0, width, height, 0, 60, 0.5)
      paintSheet(brush, current, time)
      if (picture && act.picture === "last") {
        showPicture(picture, 0)
        if (time < act.lines[0].at + 0.5) paintHandles(brush, picture, "#7A7A7A")
      }
      if (picture && act.picture === "next") {
        const coming = comingUp(act, picture, time)
        if (coming) {
          brush.faded(coming.there, () => showPicture(coming.box, 0))
          paintHandles(brush, coming.box, "#7A7A7A")
        }
      }
      paintEdges(brush, current)
      paintFormula(brush, current, time)
      paintRibbon(brush)
      paintOfficeBar(brush, measure, width, { name, tabs: TAB_NAMES, color: GREEN, paper: "#F3F2F1", ink: GREEN, icon: excelIcon })

      brush.box(0, bottom, width, SHEETS, "#E6E6E6")
      const sheet = shorten(measure, song.title || "Sheet1", UI_BOLD, 19, 260)
      const across = measure(sheet, UI_BOLD, 19) + 44
      brush.box(76, bottom, across, SHEETS - 6, "#ffffff")
      brush.box(76, bottom + SHEETS - 9, across, 3.4, GREEN)
      brush.text(sheet, 76 + across / 2, bottom + 27, UI_BOLD, 19, GREEN, "center")
      brush.text("Sheet2", 76 + across + 24, bottom + 27, UI, 19, "#444444")
      brush.text("+", 76 + across + 116, bottom + 29, UI, 26, "#444444")
      brush.box(0, bottom + SHEETS, width, STATUS, GREEN)
      brush.text(time < act.lines[act.lines.length - 1].typedTo ? "Enter" : "Ready", 16, height - 9, UI, 15, "#ffffff")
      brush.text("100%", width - 60, height - 9, UI, 15, "#ffffff")
    },
  }
}
