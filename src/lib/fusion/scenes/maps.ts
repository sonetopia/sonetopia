import { between, clamp, settle, smooth, type Rect } from "@/lib/fusion/camera"
import { caretOf, isCaretOn, setWords, typeBlock, type Block, type Brush, type Measure } from "@/lib/fusion/brush"
import { mapsIcon, microphone, placePin } from "@/lib/fusion/brands"
import type { Act, FilmLine } from "@/lib/fusion/film"
import { pick, randomFrom } from "@/lib/fusion/random"
import { BROWSER_BAR, GOOGLE_FACE, PHONE_BAR, clock, comingUp, fitSize, paintBrowser, paintDesk, paintPhoneBar } from "@/lib/fusion/scenes/parts"
import { shorten, type SceneSet, type Song } from "@/lib/fusion/scenes/scene"

/** Google Maps: every line is a place, and the way goes from one to the next. */

const TEXT = `400 $ ${GOOGLE_FACE}`
const MEDIUM = `500 $ ${GOOGLE_FACE}`
const BOLD = `700 $ ${GOOGLE_FACE}`

const DAY = {
  land: "#EDEBE4",
  block: "#E3E0D7",
  road: "#FFFFFF",
  casing: "#D5D2C8",
  highway: "#FBD87F",
  highwayCasing: "#E5B453",
  water: "#A5D3F2",
  park: "#C3E6C3",
  label: "#6D7278",
  card: "#FFFFFF",
  text: "#1F1F1F",
  faint: "#5F6368",
  edge: "#DADCE0",
  strip: "#DDE3EA",
  bar: "#FFFFFF",
  pill: "#EDF1F8",
}
const NIGHT: typeof DAY = {
  land: "#242F3E",
  block: "#2A3646",
  road: "#3D4A5F",
  casing: "#1D2735",
  highway: "#8A7651",
  highwayCasing: "#1F2835",
  water: "#17263C",
  park: "#24423F",
  label: "#98A5BE",
  card: "#1F1F1F",
  text: "#E8EAED",
  faint: "#A3A9B1",
  edge: "#4A4D52",
  strip: "#1B1C1E",
  bar: "#2E3033",
  pill: "#202124",
}
const ROUTE = "#4285F4"
const STAR = "#FBBC04"

type Spot = readonly [number, number]
type Road = { from: Spot; to: Spot; thickness: number }
type Place = { line: FilmLine; block: Block; card: Rect; pin: Spot; stars: string; note: string }
type Leg = { points: Spot[]; from: number; to: number }

/** The first part of a way. */
function along(points: readonly Spot[], part: number): Spot[] {
  const lengths = points.slice(1).map(([x, y], index) => Math.hypot(x - points[index][0], y - points[index][1]))
  let left = lengths.reduce((sum, length) => sum + length, 0) * clamp(part)
  const out: Spot[] = [points[0]]
  for (const [index, length] of lengths.entries()) {
    const [a, b] = [points[index], points[index + 1]]
    if (left <= length) {
      const t = length > 0 ? left / length : 0
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
      return out
    }
    out.push(b)
    left -= length
  }
  return out
}

export function buildMaps(act: Act, song: Song, measure: Measure): SceneSet {
  const random = randomFrom(act.seed)
  const isTall = song.shape === "tall"
  const colors = random() < 0.35 ? NIGHT : DAY
  const width = isTall ? 900 : 1600
  const panel = isTall ? 0 : 420
  const top = isTall ? 0 : BROWSER_BAR
  /** Of the map, what is not below a bar or a panel. */
  const open = { x: panel + 36, w: width - panel - 72, y: isTall ? PHONE_BAR + 220 : top + 90 }
  const size = isTall ? 62 : 54
  const pad = size * 0.5
  const widest = Math.min(open.w, isTall ? 780 : 680)

  let y = open.y
  let picture: Rect | null = null
  const pictureWidth = isTall ? 760 : 720
  const pictureHeight = pictureWidth * (isTall ? 1.08 : 0.5625)
  const pictureLeft = open.x + (open.w - pictureWidth) / 2
  if (act.picture === "last") {
    picture = { x: pictureLeft, y, w: pictureWidth, h: pictureHeight }
    y += pictureHeight + 110
  }
  let isLeft = random() < 0.5
  const places = act.lines.map((line, index): Place => {
    const font = act.isTitle && index > 0 ? TEXT : MEDIUM
    const room = widest - pad * 2
    const setting = { x: 0, y: y + pad * 0.8, width: room, font, size: fitSize(measure, line.words, font, size, room), leading: 1.16 }
    const across = setWords(measure, line.words, setting).bounds.w
    const w = Math.max(across + pad * 2, isTall ? 460 : 400)
    const spare = open.w - w
    const x = open.x + spare * (isLeft ? 0.12 * random() : 1 - 0.12 * random())
    isLeft = !isLeft
    const block = setWords(measure, line.words, { ...setting, x: x + pad })
    const h = block.bounds.h + pad * 1.5 + size * 0.66
    const pin: Spot = [x + w * (0.3 + 0.4 * random()), y + h + size * 1.95]
    y = pin[1] + size * 1.15
    return {
      line,
      block,
      card: { x, y: block.bounds.y - pad * 0.8, w, h },
      pin,
      stars: (4.5 + Math.floor(random() * 5) / 10).toFixed(1),
      note: index === 0 ? "Open now" : `${pick(random, [2, 3, 4, 5, 7, 9])} min away`,
    }
  })
  if (act.picture === "next") {
    picture = { x: pictureLeft, y: y + 10, w: pictureWidth, h: pictureHeight }
    y += pictureHeight + 60
  }
  const sheet = 236
  const height = Math.max(isTall ? 1700 : 960, y + (isTall ? sheet + 40 : 60))
  const map = { x: panel, y: top, w: width - panel, h: height - top }

  // the way: along the street below a place, and then up to the next one
  const legs = places.map(({ line, pin: [x, foot] }, index): Leg => {
    const before = places[index - 1]
    if (!before) {
      const start = x + (x > open.x + open.w / 2 ? -1 : 1) * open.w * 0.34
      return { points: [[start, foot], [x, foot]], from: line.at - 0.2, to: Math.max(line.at + 0.6, line.typedTo) }
    }
    const [bx, by] = before.pin
    const street = by + size * 0.5
    return {
      points: [[bx, by], [bx, street], [x, street], [x, foot]],
      from: Math.min(before.line.typedTo, line.at - 0.5),
      to: line.at + 0.3,
    }
  })

  const roads: Road[] = []
  const add = (from: Spot, to: Spot, thickness: number) => roads.push({ from, to, thickness })
  for (let x = map.x - 40; x < width + 60; x += 90 + random() * 110) {
    const slant = (random() - 0.5) * 90
    add([x, map.y - 20], [x + slant, height + 20], 11)
  }
  for (let at = map.y; at < height + 40; at += 80 + random() * 110) {
    const slant = (random() - 0.5) * 70
    add([map.x - 20, at], [width + 20, at + slant], 11)
  }
  for (const { points } of legs) {
    points.slice(1).forEach((point, index) => {
      const from = points[index]
      const isAcross = Math.abs(from[1] - point[1]) < 1
      if (isAcross) add([map.x - 20, point[1]], [width + 20, point[1]], 30)
      else add([point[0], map.y - 20], [point[0], height + 20], 30)
    })
  }
  const bend = map.y + map.h * (0.2 + random() * 0.6)
  const river: Spot[] = Array.from({ length: 9 }, (_, index) => [
    map.x - 80 + ((map.w + 160) * index) / 8,
    bend + Math.sin(index * 1.1 + random()) * 110,
  ])
  const lean = random() < 0.5 ? 1 : -1
  const highway: Spot[] = Array.from({ length: 9 }, (_, index) => [
    map.x + map.w * (0.5 + lean * (index / 8 - 0.5) * 1.3) + Math.sin(index * 0.8) * 60,
    map.y - 40 + ((map.h + 80) * index) / 8,
  ])
  const parks = Array.from({ length: Math.ceil(height / 420) }, (_, index): Rect => ({
    x: map.x + random() * map.w * 0.8,
    y: map.y + (index + random() * 0.6) * 420,
    w: 150 + random() * 190,
    h: 120 + random() * 170,
  }))
  const names = [song.title, song.artist].filter(Boolean).map((name) => `${shorten(measure, name, MEDIUM, 22, 300)} St`)
  // on the streets the way goes along, though never below it
  const labels = legs.flatMap(({ points }, index) => {
    const text = names[(index / 2) % Math.max(1, names.length)]
    // the first two are right next to each other
    if (!text || index % 2 > 0) return []
    const street = points[points.length - 2]
    const ends = index === 0 ? points.map(([x]) => x) : [points[1][0], street[0]]
    const w = measure(text, MEDIUM, 21)
    const after = Math.max(...ends) + 70
    const x = after + w < width - 20 ? after : Math.min(...ends) - 70 - w
    return x > map.x + 10 ? [{ text, x, y: street[1] + 7 }] : []
  })
  const tab = `${song.title || "Google Maps"} - Google Maps`

  const paintMap = (brush: Brush) => {
    brush.box(map.x, map.y, map.w, map.h, colors.land)
    for (const { x, y: from, w, h } of parks) brush.box(x, from, w, h, colors.park, 22)
    brush.line(river, colors.water, 120)
    for (const { from, to, thickness } of roads) brush.line([from, to], colors.casing, thickness + 3)
    for (const { from, to, thickness } of roads) brush.line([from, to], colors.road, thickness)
    brush.line(highway, colors.highwayCasing, 40)
    brush.line(highway, colors.highway, 32)
    for (const { text, x, y: foot } of labels) brush.text(text, x, foot, MEDIUM, 21, colors.label)
  }

  const paintRoute = (brush: Brush, time: number) => {
    let head: Spot = legs[0].points[0]
    for (const { points, from, to } of legs) {
      const part = smooth(between(from, to, time))
      if (part <= 0) break
      const passed = along(points, part)
      head = passed[passed.length - 1]
      brush.line(passed, "#1558C0", 19)
      brush.line(passed, ROUTE, 13)
    }
    brush.circle(head[0], head[1], 44, "rgba(66,133,244,0.2)")
    brush.circle(head[0], head[1], 19, "#ffffff")
    brush.circle(head[0], head[1], 13.5, ROUTE)
  }

  const paintPlace = (brush: Brush, { line, block, card, pin, stars, note }: Place, time: number) => {
    const there = settle(between(line.at - 0.32, line.at + 0.02, time))
    if (there <= 0) return
    const [x, foot] = pin
    brush.faded(there * 2, () => {
      const shade = 0.5 + there * 0.5
      brush.box(x - 17 * shade, foot - 5, 34 * shade, 10, "rgba(0,0,0,0.25)", 5)
      placePin(brush, x, foot - (1 - there) * 90, size * 1.6)
      brush.moved(0, 0, 0.6 + 0.4 * there, [x, card.y + card.h], (near) => {
        const { y: from, w, h } = card
        near.shadow(card.x, from, w, h, 26, 22, 0.3)
        near.box(card.x, from, w, h, colors.card, 26)
        // it points at the pin
        near.line([[x - 9, from + h - 4], [x, from + h + 12], [x + 9, from + h - 4]], colors.card, 10)
        typeBlock(near, block, time, colors.text)
        if (time < line.until && isCaretOn([line], time)) {
          const caret = caretOf(measure, block, time)
          if (time < line.typedTo + 0.2) near.box(caret.x + 3, caret.y - block.size * 0.8, 3.4, block.size, ROUTE)
        }
        const small = size * 0.44
        const row = from + h - pad * 0.72
        near.text(stars, card.x + pad, row, MEDIUM, small, colors.faint)
        const start = card.x + pad + measure(stars, MEDIUM, small) + 9
        near.text("★★★★★", start, row, TEXT, small, STAR)
        near.text(`·  ${note}`, start + measure("★★★★★", TEXT, small) + 12, row, TEXT, small, colors.faint)
      })
    })
  }

  const paintPhone = (brush: Brush, time: number) => {
    paintPhoneBar(brush, width, time, colors.text)
    const bar = PHONE_BAR + 14
    brush.shadow(26, bar, width - 52, 96, 48, 14, 0.25)
    brush.box(26, bar, width - 52, 96, colors.card, 48)
    mapsIcon(brush, 46, bar + 23, 50)
    brush.text(shorten(measure, song.title || "Search here", TEXT, 38, width - 330), 116, bar + 61, TEXT, 38, colors.text)
    microphone(brush, width - 176, bar + 27, 42)
    if (song.cover) brush.image(song.cover, { x: width - 108, y: bar + 18, w: 60, h: 60 }, 30)
    let x = 26
    for (const chip of ["Restaurants", "Coffee", "Home", "Hotels", "Gas"]) {
      const w = measure(chip, MEDIUM, 28) + 44
      brush.shadow(x, bar + 112, w, 58, 29, 8, 0.2)
      brush.box(x, bar + 112, w, 58, colors.card, 29)
      brush.text(chip, x + 22, bar + 151, MEDIUM, 28, colors.text)
      x += w + 14
    }
    const from = height - sheet
    brush.shadow(0, from, width, sheet + 40, 38, 22, 0.25)
    brush.box(0, from, width, sheet, colors.card, [38, 38, 0, 0])
    brush.box(width / 2 - 40, from + 16, 80, 8, colors.edge, 4)
    brush.text(shorten(measure, song.title || "Untitled", MEDIUM, 46, width - 340), 40, from + 90, MEDIUM, 46, colors.text)
    brush.text(shorten(measure, `${clock(song.duration)} min · ${song.artist || "on repeat"}`, TEXT, 32, width - 340), 40, from + 138, TEXT, 32, colors.faint)
    brush.box(width - 266, from + 52, 226, 84, "#1A73E8", 42)
    brush.text("Start", width - 153, from + 107, MEDIUM, 36, "#ffffff", "center")
    brush.box(width / 2 - 130, height - 26, 260, 9, colors.text, 4.5)
  }

  const paintPanel = (brush: Brush) => {
    if (!brush.sees(0, top, panel + 30, height)) return
    brush.shadow(0, top, panel, height - top, 0, 16, 0.25)
    brush.box(0, top, panel, height - top, colors.card)
    if (song.cover) brush.image(song.cover, { x: 0, y: top, w: panel, h: 280 })
    else brush.box(0, top, panel, 280, ROUTE)
    brush.shadow(18, top + 16, panel - 36, 52, 26, 8, 0.3)
    brush.box(18, top + 16, panel - 36, 52, colors.card, 26)
    mapsIcon(brush, 30, top + 28, 28)
    brush.text(shorten(measure, song.title || "Search Google Maps", TEXT, 20, panel - 150), 70, top + 49, TEXT, 20, colors.text)
    brush.text(shorten(measure, song.title || "Untitled", MEDIUM, 32, panel - 48), 24, top + 334, MEDIUM, 32, colors.text)
    brush.text("4.9", 24, top + 368, TEXT, 19, colors.faint)
    brush.text("★★★★★", 58, top + 368, TEXT, 19, STAR)
    brush.text(shorten(measure, song.artist, TEXT, 19, panel - 48), 24, top + 398, TEXT, 19, colors.faint)
    brush.box(0, top + 424, panel, 1.4, colors.edge)
    ;["Directions", "Save", "Nearby", "Share"].forEach((label, index) => {
      const x = 62 + index * 98
      brush.circle(x, top + 474, 26, index === 0 ? "#1A73E8" : colors.pill)
      const middle = top + 474
      if (index === 0) brush.line([[x - 8, middle + 9], [x - 8, middle - 2], [x + 8, middle - 2], [x + 3, middle - 7]], "#ffffff", 3)
      if (index === 1) brush.line([[x - 7, middle + 9], [x - 7, middle - 9], [x + 7, middle - 9], [x + 7, middle + 9], [x, middle + 3], [x - 7, middle + 9]], "#1A73E8", 2.6)
      if (index === 2) {
        brush.ring(x, middle, 9, "#1A73E8", 2.6)
        brush.circle(x, middle, 3.4, "#1A73E8")
      }
      if (index === 3) {
        brush.line([[x + 7, middle - 7], [x - 7, middle], [x + 7, middle + 7]], "#1A73E8", 2.4)
        for (const [dx, dy] of [[7, -7], [-7, 0], [7, 7]]) brush.circle(x + dx, middle + dy, 3.8, "#1A73E8")
      }
      brush.text(label, x, top + 524, TEXT, 15, "#1A73E8", "center")
    })
    brush.box(0, top + 548, panel, 1.4, colors.edge)
    const rows = [`Open · closes at ${clock(song.duration)}`, `${names[0] ?? "Main St"} 12`, "Quiet at this hour", "Suggest an edit"]
    rows.forEach((row, index) => {
      brush.circle(36, top + 588 + index * 50, 8, "#1A73E8")
      brush.text(shorten(measure, row, TEXT, 18, panel - 90), 64, top + 594 + index * 50, TEXT, 18, colors.text)
    })
  }

  return {
    frame: { x: 0, y: 0, w: width, h: height },
    lines: places.map(({ card }) => card),
    closest: isTall ? 660 : 940,
    picture,
    paint(brush, time, showPicture) {
      paintDesk(brush, width, height, ["#7FD0A6", "#2C8C8A", "#0B2B3C"])
      brush.shadow(0, 0, width, height, isTall ? 30 : 12, 50, 0.45)
      const whole = { x: 0, y: 0, w: width, h: height }
      brush.window(whole, whole, isTall ? 30 : 12, (inside) => {
        paintMap(inside)
        paintRoute(inside, time)
        if (picture) {
          const isLast = act.picture === "last"
          const coming = isLast ? { box: picture, there: 1 } : comingUp(act, picture, time)
          if (coming) {
            const { box, there } = coming
            const x = box.x + box.w / 2
            inside.faded(there, () => {
              inside.shadow(box.x - 14, box.y - 14, box.w + 28, box.h + 28, 26, 26, 0.35)
              inside.box(box.x - 14, box.y - 14, box.w + 28, box.h + 28, "#ffffff", 26)
              inside.line([[x - 14, box.y + box.h + 10], [x, box.y + box.h + 34], [x + 14, box.y + box.h + 10]], "#ffffff", 12)
              inside.line([[x, box.y + box.h + 8], [x, box.y + box.h + 28]], "#ffffff", 14)
              showPicture(box, 14)
            })
          }
        }
        for (const place of places) paintPlace(inside, place, time)
        if (isTall) paintPhone(inside, time)
        else {
          paintPanel(inside)
          paintBrowser(inside, measure, width, colors, {
            tab,
            url: `google.com/maps/place/${encodeURIComponent(song.title || "Home").replace(/%20/g, "+")}`,
            icon: (icon, x, at, across) => mapsIcon(icon, x, at, across),
            cover: song.cover,
          })
          for (const [index, sign] of ["+", "−"].entries()) {
            inside.box(width - 66, height - 150 + index * 50, 44, 48, colors.card, 6)
            inside.text(sign, width - 44, height - 116 + index * 50, BOLD, 30, colors.faint, "center")
          }
        }
      })
    },
  }
}
