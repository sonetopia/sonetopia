import { between, settle, type Rect } from "@/lib/fusion/camera"
import {
  caretOf,
  isCaretOn,
  setWords,
  typeBlock,
  writtenPart,
  writtenWords,
  type Block,
  type Brush,
  type Measure,
} from "@/lib/fusion/brush"
import {
  GOOGLE_WORD_RATIO,
  googleG,
  googleWord,
  lens,
  magnifier,
  microphone,
  spotifyIcon,
  youtubeIcon,
} from "@/lib/fusion/brands"
import type { Act, FilmLine } from "@/lib/fusion/film"
import { randomFrom } from "@/lib/fusion/random"
import { BROWSER_BAR, GOOGLE_FACE, PHONE_BAR, paintBrowser, paintPhoneBar } from "@/lib/fusion/scenes/parts"
import { boundsOf, shorten, type SceneSet, type Song } from "@/lib/fusion/scenes/scene"

/**
 * Google: a line is typed into the search box. On the results page the first line is the search and
 * the ones after it are what it finds.
 */

const TEXT = `400 $ ${GOOGLE_FACE}`
const MEDIUM = `500 $ ${GOOGLE_FACE}`
const BOLD = `700 $ ${GOOGLE_FACE}`

const LIGHT = {
  strip: "#DDE3EA",
  bar: "#FFFFFF",
  pill: "#EDF1F8",
  page: "#FFFFFF",
  text: "#1F1F1F",
  faint: "#5F6368",
  link: "#1A0DAB",
  box: "#FFFFFF",
  edge: "#DADCE0",
  button: "#F8F9FA",
  selected: "#B4D2FD",
  caret: "#1A73E8",
  skeleton: "#E8EBEF",
  keyboard: "#D1D5DB",
  key: "#FFFFFF",
  sideKey: "#ADB3BD",
}
const DARK: typeof LIGHT = {
  strip: "#1B1C1E",
  bar: "#2E3033",
  pill: "#202124",
  page: "#202124",
  text: "#E8EAED",
  faint: "#A3A9B1",
  link: "#A8C7FA",
  box: "#3B3D41",
  edge: "#4A4D52",
  button: "#303134",
  selected: "#31598F",
  caret: "#8AB4F8",
  skeleton: "#35373B",
  keyboard: "#1C1D20",
  key: "#6B6C71",
  sideKey: "#46474C",
}

const SUFFIXES = [" lyrics", "", " meaning", " chords", " karaoke"]
const TABS = ["All", "Images", "Videos", "Short videos", "News", "Maps"]

const KEYS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"]
/** Height of a phone's keyboard. */
const KEYBOARD = 590

type Query = { lines: FilmLine[]; block: Block; from: number; to: number }
type Found = { line: FilmLine; site: number; y: number; block: Block; snippet: string[] }

export function buildGoogle(act: Act, song: Song, measure: Measure): SceneSet {
  const random = randomFrom(act.seed)
  const isTall = song.shape === "tall"
  const colors = random() < 0.45 ? DARK : LIGHT
  const isHome = act.picture === null && (act.isTitle || act.lines.length === 1 || random() < 0.35)
  const width = isTall ? 900 : 1600
  const chrome = isTall ? PHONE_BAR + 104 : BROWSER_BAR
  const middle = width / 2

  // the search box
  const box = isHome
    ? isTall
      ? { x: 36, y: 530, w: 828, h: 108, size: 52, left: 92, right: 128 }
      : { x: 340, y: 390, w: 920, h: 88, size: 46, left: 82, right: 132 }
    : isTall
      ? { x: 30, y: chrome + 100, w: 840, h: 104, size: 50, left: 88, right: 128 }
      : { x: 230, y: chrome + 26, w: 880, h: 82, size: 42, left: 34, right: 180 }
  const inset = (box.h - box.size * 1.25) / 2
  const setQuery = (lines: FilmLine[], from: number, to: number): Query => ({
    lines,
    from,
    to,
    block: setWords(
      measure,
      lines.flatMap((line) => line.words),
      { x: box.x + box.left, y: box.y + inset, width: box.w - box.left - box.right, font: TEXT, size: box.size }
    ),
  })
  const queries =
    act.isTitle || !isHome
      ? [setQuery(act.isTitle ? act.lines : [act.lines[0]], -Infinity, Infinity)]
      : act.lines.map((line, index) =>
          setQuery(
            [line],
            index === 0 ? -Infinity : line.at - 0.06,
            act.lines[index + 1] ? act.lines[index + 1].at - 0.06 : Infinity
          )
        )
  const heightOf = (query: Query) => Math.max(box.h, query.block.bounds.h + inset * 2)

  // what has been found
  const column = isTall ? { x: 36, w: 828 } : { x: 244, w: 860 }
  const titleSize = isTall ? 64 : 54
  const small = isTall ? 26 : 21
  let y = box.y + heightOf(queries[0]) + (isTall ? 110 : 96)
  let picture: Rect | null = null
  const pictureWidth = isTall ? column.w : column.w * 0.74
  const pictureHeight = pictureWidth * (isTall ? 1.12 : 0.56)
  if (act.picture === "last") {
    picture = { x: column.x, y, w: pictureWidth, h: pictureHeight }
    y += pictureHeight + 44
  }
  const firstSite = Math.floor(random() * 3)
  const found = (isHome || act.isTitle ? [] : act.lines.slice(1)).map((line, index): Found => {
    const top = y
    const block = setWords(measure, line.words, {
      x: column.x,
      y: top + small * 2.9,
      width: column.w,
      font: TEXT,
      size: titleSize,
      leading: 1.16,
    })
    const snippet = [
      `${song.title}${song.artist ? ` · ${song.artist}` : ""} · Lyrics, line by line, in time with the music.`,
    ].map((text) => shorten(measure, text, TEXT, small * 1.08, column.w))
    y = block.bounds.y + block.bounds.h + small * 2.4 + 26
    return { line, site: (firstSite + index) % 3, y: top, block, snippet }
  })
  if (act.picture === "next") {
    picture = { x: column.x, y: y + 6, w: pictureWidth, h: pictureHeight }
    y += pictureHeight + 50
  }
  const keyboard = isTall && isHome ? 1260 : null
  const height = keyboard ? keyboard + KEYBOARD : Math.max(isTall ? 1600 : 940, y + 100)

  const artist = shorten(measure, song.artist, BOLD, 30, 300)

  const sites = [
    { name: "Sonetopia", url: "sonetopia.luckyabdillah.com › lyrics" },
    { name: "Spotify", url: "https://open.spotify.com › track" },
    { name: "YouTube", url: "https://www.youtube.com › watch" },
  ]
  const siteIcon = (brush: Brush, site: number, x: number, top: number, size: number) => {
    if (site === 1) spotifyIcon(brush, x, top, size)
    else if (site === 2) youtubeIcon(brush, x, top, size)
    else {
      brush.circle(x + size / 2, top + size / 2, size / 2, "#FE8147")
      brush.text("♪", x + size / 2, top + size * 0.74, BOLD, size * 0.7, "#ffffff", "center")
    }
  }

  const paintChrome = (brush: Brush, time: number) => {
    if (!brush.sees(0, 0, width, chrome)) return
    const query = act.lines[0].text
    if (isTall) {
      brush.box(0, 0, width, chrome, colors.strip, [14, 14, 0, 0])
      paintPhoneBar(brush, width, time, colors.text)
      const top = PHONE_BAR
      brush.box(24, top + 14, width - 210, 72, colors.bar, 36)
      googleG(brush, 44, top + 32, 36)
      brush.text(isHome ? "google.com" : "google.com/search", 98, top + 61, TEXT, 31, colors.text)
      brush.frame(width - 150, top + 30, 40, 40, colors.faint, 4, 9)
      brush.text("4", width - 130, top + 60, BOLD, 26, colors.faint, "center")
      for (const dot of [-14, 0, 14]) brush.circle(width - 52, top + 50 + dot, 4.4, colors.faint)
      return
    }
    paintBrowser(brush, measure, width, colors, {
      tab: isHome ? "Google" : `${query} - Google Search`,
      url: isHome ? "google.com" : `google.com/search?q=${encodeURIComponent(query).replace(/%20/g, "+")}`,
      cover: song.cover,
    })
  }

  const paintBox = (brush: Brush, time: number) => {
    const query = queries.find((item) => time < item.to) ?? queries[queries.length - 1]
    const before = queries[queries.indexOf(query) - 1]
    // it grows with the text in it
    const rows = (item: Query) => {
      const row = item.block.words.filter((word) => time >= word.from).pop()
      return row ? Math.max(box.h, row.y - item.block.words[0].y + item.block.size * 1.25 + inset * 2) : box.h
    }
    const h = Math.max(rows(query), before ? box.h + (heightOf(before) - box.h) * (1 - settle(between(query.from, query.from + 0.2, time))) : 0)
    const suggested = isHome ? settle(between(query.lines[0].at + 0.15, query.lines[0].at + 0.45, time)) : 0
    const row = isTall ? 84 : 58
    const letters = isTall ? 40 : 28
    const drop = suggested * (SUFFIXES.length * row + 26)

    if (isHome && suggested < 1 && !before) {
      const top = box.y + h + (isTall ? 60 : 44)
      const [w, tall, size] = isTall ? [300, 76, 30] : [220, 54, 21]
      ;["Google Search", "I'm Feeling Lucky"].forEach((label, index) => {
        const x = middle - w - 10 + index * (w + 20)
        brush.faded(1 - suggested, () => {
          brush.box(x, top, w, tall, colors.button, 9)
          brush.text(label, x + w / 2, top + tall / 2 + size * 0.35, TEXT, size, colors.text, "center")
        })
      })
    }
    const radius = Math.min(box.h / 2, isHome && suggested > 0 ? box.h / 2.6 : box.h / 2)
    brush.shadow(box.x, box.y, box.w, h + drop, radius, 14, colors === DARK ? 0.4 : 0.16)
    brush.box(box.x, box.y, box.w, h + drop, colors.box, radius)
    if (colors === LIGHT) brush.frame(box.x, box.y, box.w, h + drop, colors.edge, 1.4, radius)

    const foot = box.y + box.h / 2
    const icon = isTall ? 46 : 34
    if (box.left > 50) magnifier(brush, box.x + box.left / 2 - icon / 2 + 4, foot - icon / 2, icon, colors.faint)
    microphone(brush, box.x + box.w - icon * 2.55, foot - icon / 2, icon)
    lens(brush, box.x + box.w - icon * 1.35, foot - icon / 2, icon)
    if (!isHome && !isTall) {
      brush.box(box.x + box.w - icon * 3.1, foot - 18, 1.6, 36, colors.edge)
      brush.line([[box.x + box.w - 146, foot - 9], [box.x + box.w - 128, foot + 9]], colors.faint, 2.8)
      brush.line([[box.x + box.w - 128, foot - 9], [box.x + box.w - 146, foot + 9]], colors.faint, 2.8)
    }

    // the search is selected just before the next one replaces it
    const last = query.lines[query.lines.length - 1]
    if (query.to < Infinity && time > Math.max(last.typedTo + 0.05, query.to - 0.24)) {
      for (const word of query.block.words) {
        brush.box(word.x - 3, word.y - query.block.size * 0.9, word.w + 10, query.block.size * 1.22, colors.selected)
      }
    }
    typeBlock(brush, query.block, time, colors.text)
    const isTyping = found.every(({ line }) => time < line.at)
    if (isTyping && isCaretOn(query.lines, time)) {
      const caret = caretOf(measure, query.block, time)
      brush.box(caret.x + 3, caret.y - box.size * 0.86, 3.2, box.size * 1.12, colors.caret)
    }

    if (suggested > 0) {
      const written = query.lines.map((line) => writtenWords(line, time)).filter(Boolean).join(" ")
      const start = written || (song.title ?? "")
      brush.faded(suggested, () => {
        brush.box(box.x + 26, box.y + h, box.w - 52, 1.4, colors.edge)
        SUFFIXES.forEach((suffix, index) => {
          const base = box.y + h + 12 + (index + 0.5) * row + letters * 0.35
          if (base > box.y + h + drop) return
          magnifier(brush, box.x + 34, base - letters * 0.85, letters, colors.faint)
          const x = box.x + 34 + letters * 1.7
          const room = box.w - 80 - letters * 2
          const rest = suffix || (artist ? ` ${artist}` : " song")
          const text = shorten(measure, start, TEXT, letters, room - measure(rest, BOLD, letters))
          brush.text(text, x, base, TEXT, letters, colors.text)
          brush.text(rest, x + measure(text, TEXT, letters), base, BOLD, letters, colors.text)
        })
      })
    }
  }

  /** The keys go down as the letters are written. */
  const paintKeyboard = (brush: Brush, time: number, top: number) => {
    if (!brush.sees(0, top, width, KEYBOARD)) return
    brush.box(0, top, width, KEYBOARD, colors.keyboard)
    const word = act.lines.flatMap((line) => line.words).find(({ from, to }) => time >= from && time < to + 0.05)
    const pressed = word ? Array.from(writtenPart(word, time)).pop()?.toLowerCase() : undefined
    const key = (label: string, x: number, y: number, w: number, paint: string, size = 44) => {
      const isDown = label === pressed
      brush.box(x, y + 3, w, 96, "rgba(0,0,0,0.3)", 12)
      brush.box(x, y, w, 96, isDown ? colors.caret : paint, 12)
      brush.text(label, x + w / 2, y + 62, TEXT, size, isDown ? "#ffffff" : colors.text, "center")
    }
    const across = 90
    KEYS.forEach((letters, row) => {
      const start = (width - letters.length * across) / 2
      Array.from(letters).forEach((letter, index) => key(letter, start + index * across + 6, top + 26 + row * 122, across - 12, colors.key))
    })
    key("⇧", 6, top + 270, 110, colors.sideKey, 40)
    key("⌫", width - 116, top + 270, 110, colors.sideKey, 38)
    key("123", 6, top + 392, 200, colors.sideKey, 34)
    key("space", 218, top + 392, 440, colors.key, 34)
    key("search", 670, top + 392, 224, "#1A73E8", 34)
    brush.box(middle - 150, top + KEYBOARD - 26, 300, 10, colors.text, 5)
  }

  const paintResults = (brush: Brush, time: number) => {
    const top = box.y + heightOf(queries[0])
    const logo = isTall ? 210 : 150
    googleWord(brush, isTall ? middle - logo / 2 : 42, isTall ? chrome + 20 : box.y + 14, logo, colors === DARK ? "#ffffff" : undefined)
    let x = column.x
    const tabSize = isTall ? 30 : 20
    TABS.forEach((tab, index) => {
      if (x > column.x + column.w) return
      const w = measure(tab, index === 0 ? MEDIUM : TEXT, tabSize)
      brush.text(tab, x, top + tabSize * 1.9, index === 0 ? MEDIUM : TEXT, tabSize, index === 0 ? colors.text : colors.faint)
      if (index === 0) brush.box(x - 2, top + tabSize * 2.45, w + 4, 4, colors.text, 2)
      x += w + tabSize * 1.5
    })
    brush.box(0, top + tabSize * 2.62, width, 1.4, colors.edge)

    for (const { line, site, y: start, block, snippet } of found) {
      const there = settle(between(line.at - 0.3, line.at, time))
      // still loading
      brush.faded((1 - there) * (0.75 + 0.25 * Math.sin(time * 5)), () => {
        brush.circle(column.x + small * 0.95, start + small * 0.95, small * 0.95, colors.skeleton)
        brush.box(column.x + small * 2.5, start + small * 0.2, column.w * 0.3, small * 0.7, colors.skeleton, 8)
        brush.box(column.x + small * 2.5, start + small * 1.2, column.w * 0.42, small * 0.55, colors.skeleton, 8)
        brush.box(column.x, block.bounds.y + titleSize * 0.2, column.w * 0.86, titleSize * 0.72, colors.skeleton, 12)
      })
      if (there <= 0) continue
      brush.faded(there, () => {
        siteIcon(brush, site, column.x, start, small * 1.9)
        brush.text(sites[site].name, column.x + small * 2.5, start + small * 0.85, TEXT, small, colors.text)
        brush.text(sites[site].url, column.x + small * 2.5, start + small * 1.85, TEXT, small * 0.82, colors.faint)
      })
      typeBlock(brush, block, time, colors.link)
      const foot = block.bounds.y + block.bounds.h
      brush.faded(settle(between(line.typedTo - 0.1, line.typedTo + 0.4, time)), () =>
        snippet.forEach((text, row) => brush.text(text, column.x, foot + small * (1.5 + row * 1.4), TEXT, small * 1.08, colors.faint))
      )
    }
    const current = [...found].reverse().find(({ line }) => time >= line.at)
    if (current && isCaretOn([current.line], time)) {
      const caret = caretOf(measure, current.block, time)
      brush.box(caret.x + 3, caret.y - titleSize * 0.8, 3.6, titleSize * 1.04, colors.text)
    }

    if (isTall) return
    // the card about the song
    const card = { x: 1160, y: box.y + box.h + 96, w: 396 }
    const image = song.cover ? card.w * 0.8 : 0
    brush.frame(card.x, card.y, card.w, image + 260, colors.edge, 1.5, 18)
    if (song.cover) brush.image(song.cover, { x: card.x, y: card.y, w: card.w, h: image }, 18)
    brush.text(shorten(measure, song.title, TEXT, 34, card.w - 44), card.x + 22, card.y + image + 52, TEXT, 34, colors.text)
    if (song.artist) {
      brush.text(shorten(measure, `Song by ${song.artist}`, TEXT, 20, card.w - 44), card.x + 22, card.y + image + 86, TEXT, 20, colors.faint)
    }
    ;[1, 2, 0].forEach((site, index) => {
      const line = card.y + image + 116 + index * 46
      siteIcon(brush, site, card.x + 22, line, 28)
      brush.text(sites[site].name, card.x + 64, line + 21, TEXT, 20, colors.text)
    })
  }

  // with a part of the logo above it and of the suggestions below
  const [above, below] = !isHome ? [0, 0] : isTall ? [0, 190] : [150, 130]
  const focusOf = (query: Query): Rect => ({
    x: box.x,
    y: box.y - above,
    w: box.w,
    h: heightOf(query) + above + below,
  })
  const focus = act.isTitle
    ? act.lines.map(() => focusOf(queries[0]))
    : isHome
      ? queries.map(focusOf)
      : [
          focusOf(queries[0]),
          ...found.map(({ y: top, block }) =>
            boundsOf([{ x: column.x, y: top, w: column.w * 0.78, h: 10 }, block.bounds])
          ),
        ]

  return {
    frame: { x: 0, y: 0, w: width, h: height },
    lines: focus,
    closest: isTall ? 680 : 900,
    picture,
    paint(brush, time, showPicture) {
      const { ctx } = brush
      const sky = ctx.createRadialGradient(width / 2, 0, 0, width / 2, height / 2, Math.max(width, height))
      sky.addColorStop(0, colors === DARK ? "#3C4E86" : "#CFE0FF")
      sky.addColorStop(1, colors === DARK ? "#0C1024" : "#7DA2EE")
      brush.flood(sky)
      brush.shadow(0, 0, width, height, 14, 60, 0.35)
      brush.box(0, 0, width, height, colors.page, 14)
      paintChrome(brush, time)

      if (isHome) {
        const logo = isTall ? 480 : 400
        const size = logo * GOOGLE_WORD_RATIO
        googleWord(brush, middle - logo / 2, box.y - size - (isTall ? 64 : 44), logo, colors === DARK ? "#ffffff" : undefined)
        if (keyboard) paintKeyboard(brush, time, keyboard)
        if (!isTall) {
          brush.text("Gmail", width - 250, chrome + 44, TEXT, 18, colors.text)
          brush.text("Images", width - 184, chrome + 44, TEXT, 18, colors.text)
          for (let dot = 0; dot < 9; dot += 1) {
            brush.circle(width - 92 + (dot % 3) * 8, chrome + 30 + Math.floor(dot / 3) * 8, 2.4, colors.faint)
          }
          brush.circle(width - 38, chrome + 38, 17, colors.caret)
        }
      } else {
        paintResults(brush, time)
      }
      if (picture && act.picture === "last") showPicture(picture, 22)
      if (picture && act.picture === "next") {
        const pop = settle(between(act.leaves - 0.35, act.leaves, time))
        const spot = picture
        if (pop > 0) brush.faded(pop, () => showPicture(spot, 22))
      }
      paintBox(brush, time)
    },
  }
}
