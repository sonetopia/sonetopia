import { between, mix, smooth, type Rect } from "@/lib/fusion/camera"
import { setWords, type Block, type Brush, type Measure } from "@/lib/fusion/brush"
import type { Act, FilmLine } from "@/lib/fusion/film"
import { pick, randomFrom } from "@/lib/fusion/random"
import { comingUp, clock, paintDesk } from "@/lib/fusion/scenes/parts"
import { shorten, type SceneSet, type Song } from "@/lib/fusion/scenes/scene"

/**
 * The front page of a newspaper about the singer: the lines are its headlines, and a highlighter
 * goes over the words as they are sung.
 */

const MASTHEAD = '400 $ UnifrakturMaguntia, "Old English Text MT", Georgia, serif'
const HEADLINE = '700 $ "Playfair Display", Georgia, serif'
const BODY = '500 $ "EB Garamond", Georgia, serif'
const ITALIC = 'italic 500 $ "EB Garamond", Georgia, serif'
const CAPS = '700 $ "EB Garamond", Georgia, serif'

const PAPER = "#F3EDE0"
const INK = "#1C1A17"
const FAINT = "#5E584D"
const RULE = "#8D8574"
const MARKERS = ["#FFE84A", "#FFE84A", "#FFE84A", "#FF9FC2", "#9BE86A"]

const story = (title: string, artist: string) => [
  `The song was first heard shortly after midnight, and by morning nobody could say who had started it. Some remember a window. Others remember only the words.`,
  `Witnesses describe a slow opening, a held breath, and then a line that everyone seemed to know. “We only meant to listen once,” said a neighbour, who has not stopped since.`,
  `Streets were quiet. In several houses the lights were left on. ${artist || "The singer"} could not be reached for comment, but was heard humming.`,
  `Experts were asked to explain “${title}” and sang it instead. Readers who know the words are kindly asked to take their time with them.`,
  `The weather is expected to follow the chorus, with some rain in the second verse and a clear sky towards the end.`,
  `Letters keep arriving at this paper. Most are short. Many are only a single line, written by hand, and all of them ask for the volume to be turned up a little.`,
]

type Headline = { line: FilmLine; block: Block }
type Column = { x: number; y: number; rows: string[] }

export function buildNewspaper(act: Act, song: Song, measure: Measure): SceneSet {
  const random = randomFrom(act.seed)
  const isTall = song.shape === "tall"
  const marker = pick(random, MARKERS)
  const width = isTall ? 900 : 1500
  const side = isTall ? 46 : 64
  const whole = width - side * 2
  /** Where the headlines go; a wide page has another story next to them. */
  const main = isTall ? whole : 930
  const letters = isTall ? 25 : 22
  const leading = letters * 1.24
  const number = 1000 + Math.floor(random() * 58000)

  const words = story(song.title || "it", song.artist).join(" ").split(" ")
  let next = Math.floor(random() * words.length)
  const columns: Column[] = []
  /** Sets part of the story in columns next to each other. */
  const setStory = (x: number, y: number, w: number, count: number, rows: number) => {
    const gutter = 26
    const each = (w - gutter * (count - 1)) / count
    for (let column = 0; column < count; column += 1) {
      const set: string[] = []
      for (let row = 0; row < rows; row += 1) {
        let text = words[next % words.length]
        next += 1
        while (measure(`${text} ${words[next % words.length]}`, BODY, letters) <= each) {
          text += ` ${words[next % words.length]}`
          next += 1
        }
        set.push(text)
      }
      columns.push({ x: x + column * (each + gutter), y, rows: set })
    }
    return rows * leading
  }

  const name = `The ${song.artist || song.title || "Daily"} Times`
  const masthead = Math.min(isTall ? 112 : 128, (whole / Math.max(1, measure(name, MASTHEAD, 100))) * 100)
  let y = 84 + masthead * 1.12
  const underline = y + 14
  y = underline + 62

  let picture: Rect | null = null
  let photo: Rect | null = null
  const pictureHeight = main * (isTall ? 1.05 : 0.5625)
  if (act.picture === "last") {
    picture = { x: side, y, w: main, h: pictureHeight }
    y += pictureHeight + 56
  }
  const rules: number[] = []
  const headlines = act.lines.map((line, index): Headline => {
    const size = (isTall ? [98, 80] : [88, 72])[Math.min(index, 1)]
    const longest = Math.max(1, ...line.words.map((word) => measure(word.text, HEADLINE, 100)))
    const block = setWords(measure, line.words, {
      x: side,
      y,
      width: main,
      font: HEADLINE,
      size: Math.min(size, (main / longest) * 100),
      leading: 1.1,
    })
    y += block.bounds.h + 24
    y += setStory(side, y, main, isTall ? 2 : 3, isTall ? 4 : 3) + 22
    rules.push(y)
    y += 26
    return { line, block }
  })
  if (act.picture === "next") {
    picture = { x: side, y, w: main, h: pictureHeight }
    y += pictureHeight + 56
  } else if (isTall && act.picture === null) {
    photo = { x: side, y, w: main, h: main * 0.72 }
    y += photo.h + 56
  }
  y += setStory(side, y, main, isTall ? 2 : 3, isTall ? 14 : 9)
  const height = Math.max(isTall ? 1640 : 980, y + 60)
  if (!isTall) {
    const x = side + main + 44
    const w = width - side - x
    photo = { x, y: underline + 62, w, h: w * 1.05 }
    const from = photo.y + photo.h + 50
    setStory(x, from, w, 1, Math.floor((height - 50 - from) / leading))
  }
  const caption = shorten(measure, `${song.artist || "The singer"}, photographed at ${clock(song.duration / 2)}.`, ITALIC, letters, photo?.w ?? main)

  /** Turns what is in a box into a black-and-white photo, by a part. */
  const drain = (brush: Brush, { x, y: top, w, h }: Rect, much: number) => {
    if (much <= 0) return
    const { ctx } = brush
    const before = ctx.globalCompositeOperation
    ctx.globalCompositeOperation = "saturation"
    brush.faded(much, () => brush.box(x, top, w, h, "#808080"))
    ctx.globalCompositeOperation = before
  }

  /** The highlighter is at the word that is being sung. */
  const paintMarker = (brush: Brush, { block }: Headline, time: number) => {
    block.words.forEach((word, index) => {
      const swept = between(word.from, word.to, time)
      if (swept <= 0) return
      const after = block.words[index + 1]
      const isJoined = after && after.y === word.y && time >= after.from
      const w = isJoined ? after.x - word.x + 1 : (word.w + 12) * swept
      brush.box(word.x - 6, word.y - block.size * 0.76, w, block.size * 0.98, marker)
    })
  }

  return {
    frame: { x: 0, y: 0, w: width, h: height },
    lines: headlines.map(({ block }) => ({ ...block.bounds, w: Math.max(block.bounds.w, main * 0.7) })),
    closest: isTall ? 690 : 980,
    picture,
    paint(brush, time, showPicture) {
      paintDesk(brush, width, height, ["#6B5644", "#3E3026", "#120D0A"])
      brush.shadow(0, 0, width, height, 0, 46, 0.6)
      brush.box(0, 0, width, height, PAPER)

      // it has been folded once
      if (brush.sees(0, height * 0.5 - 40, width, 80)) {
        const fold = brush.ctx.createLinearGradient(0, height * 0.5 - 40, 0, height * 0.5 + 40)
        fold.addColorStop(0, "rgba(90,70,40,0)")
        fold.addColorStop(0.5, "rgba(90,70,40,0.09)")
        fold.addColorStop(0.52, "rgba(255,255,255,0.3)")
        fold.addColorStop(1, "rgba(255,255,255,0)")
        brush.box(0, height * 0.5 - 40, width, 80, fold)
      }

      // the masthead
      const small = isTall ? 21 : 20
      brush.text(`VOL. ${clock(song.duration).replace(":", ".")}  ·  No. ${number.toLocaleString("en-US")}`, side, 52, CAPS, small, INK)
      brush.text(`${clock(time)} EDITION`, width - side, 52, CAPS, small, INK, "right")
      brush.box(side, 68, whole, 1.6, INK)
      brush.text(name, width / 2, 68 + masthead * 0.98, MASTHEAD, masthead, INK, "center")
      brush.box(side, underline, whole, 4, INK)
      brush.text("“All the Songs That Are Fit to Sing”", side, underline + 29, ITALIC, small, INK)
      brush.text("PRICE: ONE LISTEN", width - side, underline + 29, CAPS, small, INK, "right")
      brush.box(side, underline + 40, whole, 1.6, INK)
      if (!isTall) brush.box(side + main + 22, underline + 62, 1.4, height - underline - 120, RULE)

      for (const headline of headlines) {
        paintMarker(brush, headline, time)
        const { block } = headline
        for (const word of block.words) brush.text(word.text, word.x, word.y, word.font, block.size, INK)
      }
      rules.forEach((rule) => brush.box(side, rule, main, 1.4, RULE))
      for (const { x, y: top, rows } of columns) {
        if (!brush.sees(x, top, main, rows.length * leading)) continue
        rows.forEach((row, index) => brush.text(row, x, top + (index + 0.8) * leading, BODY, letters, "#38342D"))
      }
      if (photo) {
        const { x, y: top, w, h } = photo
        if (song.cover) {
          brush.image(song.cover, photo)
          if (brush.sees(x, top, w, h)) drain(brush, photo, 1)
        } else {
          brush.box(x, top, w, h, "#B9B1A2")
          brush.text("♪", x + w / 2, top + h * 0.66, HEADLINE, h * 0.5, PAPER, "center")
        }
        brush.text(caption, x, top + h + letters * 1.2, ITALIC, letters, FAINT)
      }
      if (picture && act.picture === "last") {
        showPicture(picture, 0)
        // it loses its colours as soon as the camera has let go of it
        const cut = act.cut
        drain(brush, picture, cut ? smooth(between(mix(cut.from, cut.to, 0.35), cut.to + 0.35, time)) : 1)
        brush.text(shorten(measure, "The scene as our readers last saw it.", ITALIC, letters, main), side, picture.y + picture.h + letters * 1.2, ITALIC, letters, FAINT)
      }
      if (picture && act.picture === "next") {
        const coming = comingUp(act, picture, time)
        if (coming) brush.faded(coming.there, () => showPicture(coming.box, 0))
      }
    },
  }
}
