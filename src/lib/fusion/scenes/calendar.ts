import { between, settle, type Rect } from "@/lib/fusion/camera"
import { riseBlock, setWords, type Block, type Brush, type Measure } from "@/lib/fusion/brush"
import { calendarIcon, magnifier } from "@/lib/fusion/brands"
import type { Act, FilmLine } from "@/lib/fusion/film"
import { pick, randomFrom } from "@/lib/fusion/random"
import { BROWSER_BAR, GOOGLE_FACE, PHONE_BAR, clock, comingUp, fitSize, paintBrowser, paintDesk, paintPhoneBar } from "@/lib/fusion/scenes/parts"
import { css, shorten, type SceneSet, type Song } from "@/lib/fusion/scenes/scene"

/** Google Calendar: every line is an event on a day of its own, ticked off once it has been sung. */

const TEXT = `400 $ ${GOOGLE_FACE}`
const MEDIUM = `500 $ ${GOOGLE_FACE}`

const LIGHT = {
  page: "#FFFFFF",
  side: "#F8FAFD",
  text: "#1F1F1F",
  faint: "#5F6368",
  edge: "#DADCE0",
  strip: "#DDE3EA",
  bar: "#FFFFFF",
  pill: "#EDF1F8",
  today: "#0B57D0",
  pale: 0.2,
}
const DARK: typeof LIGHT = {
  page: "#131314",
  side: "#1B1B1B",
  text: "#E3E3E3",
  faint: "#A3A9B1",
  edge: "#3C4043",
  strip: "#1B1C1E",
  bar: "#2E3033",
  pill: "#202124",
  today: "#8AB4F8",
  pale: 0.3,
}
/** Colours an event can have: tomato, tangerine, sage, basil, peacock, blueberry, grape, flamingo. */
const COLORS = ["#D50000", "#F4511E", "#2AA66B", "#0B8043", "#0B8FD9", "#3F51B5", "#8E24AA", "#DB5E54"]
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const CHORES = ["Standup", "Lunch", "Gym", "Call mom", "Groceries", "Dentist", "Laundry", "Coffee", "Practice"]

type Event = { line: FilmLine; block: Block; box: Rect; color: string; day: number; hours: string }
type Chore = { label: string; box: Rect; color: string }

export function buildCalendar(act: Act, song: Song, measure: Measure): SceneSet {
  const random = randomFrom(act.seed)
  const isTall = song.shape === "tall"
  const colors = random() < 0.35 ? DARK : LIGHT
  const width = isTall ? 900 : 1600
  const month = Math.floor(random() * 12)
  const first = 2 + Math.floor(random() * 20)
  const weekday = Math.floor(random() * 7)
  const palette = Math.floor(random() * COLORS.length)
  const step = pick(random, [1, 3])
  const today = first

  const header = isTall ? PHONE_BAR + 108 : BROWSER_BAR + 74
  const side = isTall ? 0 : 250
  const gutter = isTall ? 0 : 74
  /** Of the days that are next to each other on a wide screen. */
  const across = (width - side - gutter) / 4
  const grid = { x: side + gutter, y: header + 112 }
  const size = isTall ? 60 : 47

  let y = isTall ? header : grid.y + 34
  let picture: Rect | null = null
  let banner: Rect | null = null
  if (isTall) {
    const isPicture = act.picture === "last"
    const box = { x: 0, y, w: width, h: isPicture ? width * 1.02 : 270 }
    if (isPicture) picture = box
    else banner = box
    y += box.h + 44
  } else if (act.picture === "last") {
    picture = { x: grid.x + (across * 4 - 760) / 2, y: y + 16, w: 760, h: 428 }
    y += 428 + 150
  }
  let lowest = y
  const events = act.lines.map((line, index): Event => {
    const pad = size * 0.36
    const place = isTall
      ? { x: 156, y, w: width - 186 }
      : { x: grid.x + across * index + 4, y: y + [0, 118, 30, 160][index % 4], w: across - 16 }
    const room = place.w - pad * 2 - (isTall ? 74 : 0)
    const font = act.isTitle && index > 0 ? TEXT : MEDIUM
    const block = setWords(measure, line.words, {
      x: place.x + pad,
      y: place.y + pad * 0.8,
      width: room,
      font,
      size: fitSize(measure, line.words, font, size, room),
      leading: 1.16,
    })
    const box = { ...place, h: block.bounds.h + pad * 1.5 + size * 0.62 }
    if (isTall) y += box.h + 46
    lowest = Math.max(lowest, box.y + box.h)
    return { line, block, box, color: COLORS[(palette + index * step) % COLORS.length], day: index, hours: `${clock(line.at)} – ${clock(line.until)}` }
  })
  let foot = lowest + (isTall ? 30 : 50)
  if (act.picture === "next") {
    picture = isTall ? { x: 0, y: foot + 10, w: width, h: width * 1.02 } : { x: grid.x + (across * 4 - 760) / 2, y: foot + 30, w: 760, h: 428 }
    foot = picture.y + picture.h + (isTall ? 20 : 110)
  }
  const height = Math.max(isTall ? 1640 : 980, foot + (isTall ? 230 : 160))

  const chores: Chore[] = []
  if (isTall) {
    // what else there is to do in the days after
    for (let at = foot + 10, index = 0; at < height - 60; at += 104, index += 1) {
      chores.push({ label: pick(random, CHORES), box: { x: 156, y: at, w: width - 186, h: 78 }, color: COLORS[(palette + index + 4) % COLORS.length] })
    }
  } else {
    for (let column = 0; column < 4; column += 1) {
      const above = events[column]?.box
      const from = Math.max(foot - 10, above ? above.y + above.h + 40 : 0)
      const at = column < events.length && act.picture !== "next" ? (above?.y ?? 0) + (above?.h ?? 0) + 34 + random() * 50 : from + random() * 60
      chores.push({ label: pick(random, CHORES), box: { x: grid.x + across * column + 4, y: at, w: across - 16, h: 62 }, color: COLORS[(palette + column + 4) % COLORS.length] })
    }
  }
  const dayName = (day: number) => DAYS[(weekday + day) % 7]

  /** Hills under a sky, as above every month in the app. */
  const paintBanner = (brush: Brush, { x, y: top, w, h }: Rect) => {
    if (!brush.sees(x, top, w, h)) return
    brush.window({ x, y: top, w, h }, { x, y: top, w, h }, 0, (inside) => {
      const sky = inside.ctx.createLinearGradient(0, top, 0, top + h)
      sky.addColorStop(0, css(song.tint))
      sky.addColorStop(1, "#FCE8C8")
      inside.box(x, top, w, h, sky)
      inside.circle(x + w * 0.76, top + h * 0.4, h * 0.2, "#FFF6DC")
      inside.circle(x + w * 0.2, top + h * 1.75, h * 1.1, "#6FA58B")
      inside.circle(x + w * 0.62, top + h * 2.3, h * 1.6, "#4C8A76")
      inside.circle(x + w * 0.98, top + h * 1.7, h * 1, "#35705F")
      inside.text(MONTHS[month], x + 44, top + 74, MEDIUM, 46, "rgba(0,0,0,0.72)")
    })
  }

  const paintEvent = (brush: Brush, { line, block, box, color, hours }: Event, time: number) => {
    const there = settle(between(line.at - 0.3, line.at + 0.08, time))
    if (there <= 0) return
    const done = between(line.until - 0.06, line.until + 0.26, time)
    brush.faded(there, () => {
      const h = box.h * (0.4 + 0.6 * there)
      brush.box(box.x, box.y, box.w, h, color, isTall ? 18 : 10)
      if (there < 0.6) return
      riseBlock(brush, block, time, "#ffffff")
      brush.text(hours, block.bounds.x, box.y + box.h - size * 0.36, TEXT, size * 0.46, "rgba(255,255,255,0.88)")
      if (isTall) {
        const [x, middle] = [box.x + box.w - 52, box.y + box.h / 2]
        brush.ring(x, middle, 23, "#ffffff", 4)
        if (done > 0) {
          brush.circle(x, middle, 25 * settle(done), "#ffffff")
          brush.line([[x - 11, middle], [x - 3, middle + 9], [x + 12, middle - 9]], color, 5)
        }
      }
      if (done <= 0) return
      const feet = [...new Set(block.words.map((word) => word.y))]
      feet.forEach((row, index) => {
        const part = between(index / feet.length, (index + 1) / feet.length, done)
        const words = block.words.filter((word) => word.y === row)
        const last = words[words.length - 1]
        brush.box(words[0].x - 4, row - block.size * 0.3, (last.x + last.w - words[0].x + 8) * part, block.size * 0.07, "#ffffff")
      })
    })
  }

  const paintChores = (brush: Brush) => {
    for (const { label, box, color } of chores) {
      brush.faded(colors.pale, () => brush.box(box.x, box.y, box.w, box.h, color, isTall ? 16 : 8))
      brush.box(box.x, box.y, 7, box.h, color, [6, 0, 0, 6])
      brush.text(label, box.x + 24, box.y + box.h / 2 + (isTall ? 12 : 8), TEXT, isTall ? 34 : 22, colors.text)
    }
  }

  const paintPhone = (brush: Brush, time: number) => {
    brush.box(0, 0, width, header, colors.page)
    paintPhoneBar(brush, width, time, colors.text)
    const middle = PHONE_BAR + 54
    for (const row of [-12, 0, 12]) brush.box(42, middle + row - 2, 40, 4.5, colors.faint, 2)
    brush.text(MONTHS[month], 124, middle + 15, MEDIUM, 44, colors.text)
    const after = 124 + measure(MONTHS[month], MEDIUM, 44) + 22
    brush.line([[after, middle - 4], [after + 10, middle + 7], [after + 20, middle - 4]], colors.faint, 4)
    magnifier(brush, width - 256, middle - 26, 52, colors.faint)
    brush.frame(width - 172, middle - 21, 42, 42, colors.faint, 4, 8)
    brush.text(String(today), width - 151, middle + 11, MEDIUM, 24, colors.faint, "center")
    if (song.cover) brush.image(song.cover, { x: width - 96, y: middle - 29, w: 58, h: 58 }, 29)
  }

  const paintDays = (brush: Brush, time: number) => {
    for (const { line, box, day } of events) {
      const isNow = day === 0
      const there = Math.max(isNow ? 1 : 0.35, between(line.at - 0.3, line.at, time))
      brush.faded(there, () => {
        brush.text(dayName(day), 78, box.y + 34, MEDIUM, 28, isNow ? colors.today : colors.faint, "center")
        if (isNow) brush.circle(78, box.y + 82, 37, colors.today)
        brush.text(String(first + day), 78, box.y + 98, TEXT, 44, isNow ? colors.page : colors.text, "center")
      })
    }
  }

  const paintDesktop = (brush: Brush, time: number) => {
    // the hours
    for (let row = 0; grid.y + row * 96 < height; row += 1) {
      const at = grid.y + row * 96
      brush.box(side + gutter - 10, at, width, 1.2, colors.edge)
      if (row > 0) brush.text(`${((row + 7) % 12) + 1} ${row + 8 < 12 ? "AM" : "PM"}`, side + gutter - 18, at + 6, TEXT, 15, colors.faint, "right")
    }
    for (let column = 0; column < 4; column += 1) {
      const x = grid.x + across * column
      const isNow = column === 0
      brush.box(x, grid.y - 24, 1.2, height, colors.edge)
      brush.text(dayName(column).toUpperCase(), x + across / 2, header + 34, MEDIUM, 17, isNow ? colors.today : colors.faint, "center")
      if (isNow) brush.circle(x + across / 2, header + 72, 29, colors.today)
      brush.text(String(first + column), x + across / 2, header + 84, TEXT, 34, isNow ? colors.page : colors.text, "center")
    }
    paintChores(brush)
    // the red line of this moment goes through the day that is being sung, behind the words
    const now = events.filter(({ line }) => time >= line.at).pop()
    const at = now ? now.box.y + now.box.h * between(now.line.at, now.line.until, time) : 0
    if (now) brush.box(now.box.x - 4, at - 1.6, across, 3.2, "#EA4335")
    for (const event of events) paintEvent(brush, event, time)
    if (now) brush.circle(now.box.x - 4, at, 8, "#EA4335")
    // the header and what is on the left
    brush.box(0, BROWSER_BAR, width, header - BROWSER_BAR, colors.side)
    const middle = BROWSER_BAR + 37
    for (const row of [-7, 0, 7]) brush.box(24, middle + row - 1.2, 22, 2.6, colors.faint)
    calendarIcon(brush, 64, middle - 21, 42)
    brush.text("Calendar", 120, middle + 9, TEXT, 26, colors.text)
    brush.frame(270, middle - 21, 92, 42, colors.faint, 1.4, 21)
    brush.text("Today", 316, middle + 7, MEDIUM, 18, colors.text, "center")
    brush.line([[396, middle - 8], [388, middle], [396, middle + 8]], colors.faint, 2.6)
    brush.line([[428, middle - 8], [436, middle], [428, middle + 8]], colors.faint, 2.6)
    brush.text(MONTHS[month], 466, middle + 9, TEXT, 27, colors.text)
    magnifier(brush, width - 270, middle - 14, 28, colors.faint)
    brush.frame(width - 218, middle - 20, 116, 40, colors.faint, 1.4, 20)
    brush.text("4 days", width - 160, middle + 7, MEDIUM, 18, colors.text, "center")
    if (song.cover) brush.image(song.cover, { x: width - 74, y: middle - 20, w: 40, h: 40 }, 20)

    brush.box(0, header, side, height - header, colors.side)
    brush.shadow(18, header + 16, 142, 58, 18, 8, 0.2)
    brush.box(18, header + 16, 142, 58, colors.page, 18)
    brush.line([[42, header + 45], [62, header + 45]], colors.text, 3)
    brush.line([[52, header + 35], [52, header + 55]], colors.text, 3)
    brush.text("Create", 80, header + 52, MEDIUM, 20, colors.text)
    const small = header + 122
    brush.text(MONTHS[month], 24, small, MEDIUM, 17, colors.text)
    for (let cell = 0; cell < 35; cell += 1) {
      const date = cell - ((weekday - first + 36) % 7) + 1
      if (date < 1 || date > 30) continue
      const [x, at] = [34 + (cell % 7) * 30, small + 44 + Math.floor(cell / 7) * 30]
      if (date === today) brush.circle(x, at - 5, 13, colors.today)
      brush.text(String(date), x, at, TEXT, 14, date === today ? colors.page : colors.text, "center")
    }
    brush.text("My calendars", 24, small + 232, MEDIUM, 17, colors.text)
    ;[song.artist || "Me", "Songs", "Birthdays", "Tasks"].forEach((label, index) => {
      const at = small + 254 + index * 34
      brush.box(24, at, 20, 20, COLORS[(palette + index * 2) % COLORS.length], 4)
      brush.line([[28, at + 10], [32, at + 14], [40, at + 6]], "#ffffff", 2.4)
      brush.text(shorten(measure, label, TEXT, 17, side - 80), 56, at + 16, TEXT, 17, colors.text)
    })
  }

  return {
    frame: { x: 0, y: 0, w: width, h: height },
    lines: events.map(({ box }) => box),
    closest: isTall ? 690 : 700,
    picture,
    paint(brush, time, showPicture) {
      paintDesk(brush, width, height, ["#A9C7FF", "#5A7FD6", "#182448"])
      brush.shadow(0, 0, width, height, isTall ? 30 : 12, 50, 0.45)
      const whole = { x: 0, y: 0, w: width, h: height }
      brush.window(whole, whole, isTall ? 30 : 12, (inside) => {
        inside.box(0, 0, width, height, colors.page)
        const coming = !picture ? null : act.picture === "last" ? { box: picture, there: 1 } : comingUp(act, picture, time)
        /** On a screen it is what the video call in an open event shows. */
        const paintCall = () => {
          if (!coming) return
          const { box, there } = coming
          inside.faded(there, () => {
            if (!isTall) {
              inside.shadow(box.x - 22, box.y - 22, box.w + 44, box.h + 116, 20, 30, 0.35)
              inside.box(box.x - 22, box.y - 22, box.w + 44, box.h + 116, colors.page, 20)
              inside.box(box.x, box.y + box.h + 22, 240, 50, "#1A73E8", 25)
              inside.text("Join with Google Meet", box.x + 120, box.y + box.h + 54, MEDIUM, 18, "#ffffff", "center")
              inside.text(shorten(measure, song.title, TEXT, 20, 420), box.x + 264, box.y + box.h + 54, TEXT, 20, colors.faint)
            }
            showPicture(box, isTall ? 0 : 10)
          })
        }
        if (isTall) {
          if (banner) paintBanner(inside, banner)
          paintCall()
          paintDays(inside, time)
          paintChores(inside)
          for (const event of events) paintEvent(inside, event, time)
          paintPhone(inside, time)
          const [x, at] = [width - 172, height - 216]
          inside.shadow(x, at, 124, 124, 34, 18, 0.3)
          inside.box(x, at, 124, 124, colors === DARK ? "#0842A0" : "#C2E7FF", 34)
          const ink = colors === DARK ? "#D3E3FD" : "#001D35"
          inside.line([[x + 40, at + 62], [x + 84, at + 62]], ink, 6)
          inside.line([[x + 62, at + 40], [x + 62, at + 84]], ink, 6)
          inside.box(width / 2 - 130, height - 26, 260, 9, colors.text, 4.5)
          return
        }
        paintDesktop(inside, time)
        paintCall()
        paintBrowser(inside, measure, width, colors, {
          tab: `Google Calendar - ${MONTHS[month]}`,
          url: "calendar.google.com/calendar/u/0/r/customday",
          icon: calendarIcon,
          cover: song.cover,
        })
      })
    },
  }
}
