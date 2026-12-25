import type { Brush } from "@/lib/fusion/brush"

/** The marks of the apps the scenes take place in. */

const paths = new Map<string, Path2D>()
/** Made on first use: there is no `Path2D` where the tests run. */
function pathOf(data: string) {
  let path = paths.get(data)
  if (!path) {
    path = new Path2D(data)
    paths.set(data, path)
  }
  return path
}

const GOOGLE = ["#4285F4", "#EA4335", "#FBBC05", "#34A853"] as const
/** The word, 272 by 92, with the colour of each letter. */
const GOOGLE_WORD: readonly [string, string][] = [
  [
    GOOGLE[1],
    "M115.75 47.18c0 12.77-9.99 22.18-22.25 22.18s-22.25-9.41-22.25-22.18C71.25 34.32 81.24 25 93.5 25s22.25 9.32 22.25 22.18zm-9.74 0c0-7.98-5.79-13.44-12.51-13.44S80.99 39.2 80.99 47.18c0 7.9 5.79 13.44 12.51 13.44s12.51-5.55 12.51-13.44z",
  ],
  [
    GOOGLE[2],
    "M163.75 47.18c0 12.77-9.99 22.18-22.25 22.18s-22.25-9.41-22.25-22.18c0-12.85 9.99-22.18 22.25-22.18s22.25 9.32 22.25 22.18zm-9.74 0c0-7.98-5.79-13.44-12.51-13.44s-12.51 5.46-12.51 13.44c0 7.9 5.79 13.44 12.51 13.44s12.51-5.55 12.51-13.44z",
  ],
  [
    GOOGLE[0],
    "M209.75 26.34v39.82c0 16.38-9.66 23.07-21.08 23.07-10.75 0-17.22-7.19-19.66-13.07l8.48-3.53c1.51 3.61 5.21 7.87 11.17 7.87 7.31 0 11.84-4.51 11.84-13v-3.19h-.34c-2.18 2.69-6.38 5.04-11.68 5.04-11.09 0-21.25-9.66-21.25-22.09 0-12.52 10.16-22.26 21.25-22.26 5.29 0 9.49 2.35 11.68 4.96h.34v-3.61h9.25zm-8.56 20.92c0-7.81-5.21-13.52-11.84-13.52-6.72 0-12.35 5.71-12.35 13.52 0 7.73 5.63 13.36 12.35 13.36 6.63 0 11.84-5.63 11.84-13.36z",
  ],
  [GOOGLE[3], "M225 3v65h-9.5V3h9.5z"],
  [
    GOOGLE[1],
    "M262.02 54.48l7.56 5.04c-2.44 3.61-8.32 9.83-18.48 9.83-12.6 0-22.01-9.74-22.01-22.18 0-13.19 9.49-22.18 20.92-22.18 11.51 0 17.14 9.16 18.98 14.11l1.01 2.52-29.65 12.28c2.27 4.45 5.8 6.72 10.75 6.72 4.96 0 8.4-2.44 10.92-6.14zm-23.27-7.98l19.82-8.23c-1.09-2.77-4.37-4.7-8.23-4.7-4.95 0-11.84 4.37-11.59 12.93z",
  ],
  [
    GOOGLE[0],
    "M35.29 41.41V32H67c.31 1.64.47 3.58.47 5.68 0 7.06-1.93 15.79-8.15 22.01-6.05 6.3-13.78 9.66-24.02 9.66C16.32 69.35.36 53.89.36 34.91.36 15.93 16.32.47 35.3.47c10.5 0 17.98 4.12 23.6 9.49l-6.64 6.64c-4.03-3.78-9.49-6.72-16.97-6.72-13.86 0-24.7 11.17-24.7 25.03 0 13.86 10.84 25.03 24.7 25.03 8.99 0 14.11-3.61 17.39-6.89 2.66-2.66 4.41-6.46 5.1-11.65l-22.49.01z",
  ],
]
export const GOOGLE_WORD_RATIO = 92 / 272

/** `paint` is for a dark page, where the word is white. */
export function googleWord(brush: Brush, x: number, y: number, width: number, paint?: string) {
  for (const [color, data] of GOOGLE_WORD) brush.icon(pathOf(data), x, y, width, 272, paint ?? color)
}

const GOOGLE_G: readonly [string, string][] = [
  [GOOGLE[0], "M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"],
  [GOOGLE[3], "M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"],
  [GOOGLE[2], "M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"],
  [GOOGLE[1], "M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"],
]
export function googleG(brush: Brush, x: number, y: number, size: number) {
  for (const [color, data] of GOOGLE_G) brush.icon(pathOf(data), x, y, size, 24, color)
}

export function microphone(brush: Brush, x: number, y: number, size: number) {
  const unit = size / 24
  brush.box(x + 9 * unit, y + 2 * unit, 6 * unit, 12 * unit, GOOGLE[0], 3 * unit)
  brush.ring(x + 12 * unit, y + 11 * unit, 6.2 * unit, GOOGLE[1], 2 * unit, 0, Math.PI / 2)
  brush.ring(x + 12 * unit, y + 11 * unit, 6.2 * unit, GOOGLE[2], 2 * unit, Math.PI / 2, Math.PI)
  brush.box(x + 11 * unit, y + 17.5 * unit, 2 * unit, 4.5 * unit, GOOGLE[3])
}

export function lens(brush: Brush, x: number, y: number, size: number) {
  const unit = size / 24
  const at = (px: number, py: number) => [x + px * unit, y + py * unit] as const
  const thickness = 2.4 * unit
  brush.line([at(3, 9), at(3, 6), at(5, 4), at(8, 4)], GOOGLE[1], thickness)
  brush.line([at(16, 4), at(19, 4), at(21, 6), at(21, 9)], GOOGLE[2], thickness)
  brush.line([at(3, 15), at(3, 18), at(5, 20), at(8, 20)], GOOGLE[0], thickness)
  brush.circle(...at(12, 12), 3.6 * unit, GOOGLE[0])
  brush.circle(...at(19, 18.5), 2 * unit, GOOGLE[3])
}

export function magnifier(brush: Brush, x: number, y: number, size: number, paint: string) {
  const unit = size / 24
  brush.ring(x + 10 * unit, y + 10 * unit, 6 * unit, paint, 2 * unit)
  brush.line([[x + 14.6 * unit, y + 14.6 * unit], [x + 20 * unit, y + 20 * unit]], paint, 2.2 * unit)
}

/** Microsoft Word: a page of four blues behind a square with a W. */
export function wordIcon(brush: Brush, x: number, y: number, size: number) {
  const unit = size / 32
  const bands = ["#41A5EE", "#2B7CD3", "#185ABD", "#103F91"]
  bands.forEach((color, index) => {
    const radius = [
      index === 0 ? 1.8 * unit : 0,
      index === 0 ? 1.8 * unit : 0,
      index === 3 ? 1.8 * unit : 0,
      index === 3 ? 1.8 * unit : 0,
    ]
    brush.box(x + 9 * unit, y + (2 + index * 7) * unit, 22 * unit, 7.05 * unit, color, radius)
  })
  brush.box(x + 1.6 * unit, y + 8.6 * unit, 16 * unit, 16 * unit, "rgba(0,0,0,0.22)", 1.6 * unit)
  brush.box(x + unit, y + 8 * unit, 16 * unit, 16 * unit, "#185ABD", 1.6 * unit)
  const at = (px: number, py: number) => [x + px * unit, y + py * unit] as const
  brush.line([at(4.2, 12.2), at(6.4, 19.6), at(9, 12.4), at(11.6, 19.6), at(13.8, 12.2)], "#ffffff", 1.9 * unit)
}

export function spotifyIcon(brush: Brush, x: number, y: number, size: number) {
  const unit = size / 24
  brush.circle(x + 12 * unit, y + 12 * unit, 12 * unit, "#1ED760")
  for (const [row, half, thickness] of [
    [8.4, 6.4, 2.1],
    [12.2, 5.4, 1.8],
    [15.7, 4.4, 1.5],
  ]) {
    const at = (px: number, py: number) => [x + (12 + px) * unit, y + (row + py) * unit] as const
    brush.line([at(-half, 0.3), at(-half * 0.45, -0.6), at(half * 0.2, -0.4), at(half * 0.7, 0.6), at(half, 1.6)], "#121212", thickness * unit)
  }
}

export function youtubeIcon(brush: Brush, x: number, y: number, size: number) {
  const unit = size / 24
  brush.box(x, y + 3.6 * unit, 24 * unit, 16.8 * unit, "#FF0033", 4.6 * unit)
  brush.icon(pathOf("M9.6 8.4 15.9 12 9.6 15.6z"), x, y, size, 24, "#ffffff")
}

const WHATSAPP =
  "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"
const TELEGRAM_PLANE =
  "M16.906 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"

export type Messenger = "whatsapp" | "messages" | "instagram" | "telegram"
export const MESSENGERS: readonly Messenger[] = ["whatsapp", "messages", "instagram", "telegram"]

/** A tile on a phone, with the app's mark in it. */
export function messengerIcon(brush: Brush, app: Messenger, x: number, y: number, size: number) {
  if (!brush.sees(x, y, size, size)) return
  const { ctx } = brush
  const radius = size * 0.235
  const down = (from: string, to: string) => {
    const paint = ctx.createLinearGradient(x, y, x, y + size)
    paint.addColorStop(0, from)
    paint.addColorStop(1, to)
    return paint
  }
  const middle = [x + size / 2, y + size / 2] as const
  switch (app) {
    case "whatsapp":
      brush.box(x, y, size, size, down("#5BF675", "#1FB141"), radius)
      brush.icon(pathOf(WHATSAPP), x + size * 0.15, y + size * 0.15, size * 0.7, 24, "#ffffff")
      return
    case "messages":
      brush.box(x, y, size, size, down("#5BF675", "#0BBD2A"), radius)
      brush.icon(
        pathOf("M12 4C6.9 4 3 7.2 3 11.2c0 2.5 1.5 4.6 3.8 5.9-.1 1.1-.7 2.1-1.6 2.8 1.7 0 3.3-.6 4.5-1.7.7.1 1.5.2 2.3.2 5.1 0 9-3.2 9-7.2S17.1 4 12 4z"),
        x + size * 0.1,
        y + size * 0.1,
        size * 0.8,
        24,
        "#ffffff"
      )
      return
    case "instagram": {
      const paint = ctx.createRadialGradient(x + size * 0.27, y + size * 1.07, 0, x + size * 0.27, y + size * 1.07, size * 1.2)
      for (const [stop, color] of [
        [0, "#FFDD55"],
        [0.12, "#FFDD55"],
        [0.45, "#FF543E"],
        [0.72, "#C837AB"],
        [1, "#5B4FE9"],
      ] as const) {
        paint.addColorStop(stop, color)
      }
      brush.box(x, y, size, size, paint, radius)
      brush.frame(x + size * 0.2, y + size * 0.2, size * 0.6, size * 0.6, "#ffffff", size * 0.065, size * 0.18)
      brush.ring(...middle, size * 0.145, "#ffffff", size * 0.065)
      brush.circle(x + size * 0.665, y + size * 0.335, size * 0.04, "#ffffff")
      return
    }
    case "telegram":
      brush.box(x, y, size, size, down("#37BBFE", "#007DBB"), radius)
      brush.icon(pathOf(TELEGRAM_PLANE), x - size * 0.06, y - size * 0.06, size * 1.1, 24, "#ffffff")
  }
}

/** Microsoft Excel: a sheet of four greens behind a square with an X. */
export function excelIcon(brush: Brush, x: number, y: number, size: number) {
  const unit = size / 32
  const at = (px: number, py: number) => [x + px * unit, y + py * unit] as const
  for (const [px, py, h, color] of [
    [9, 2, 9.4, "#21A366"],
    [20, 2, 9.4, "#33C481"],
    [9, 11.3, 9.5, "#107C41"],
    [20, 11.3, 9.5, "#21A366"],
    [9, 20.7, 9.3, "#185C37"],
    [20, 20.7, 9.3, "#107C41"],
  ] as const) {
    brush.box(...at(px, py), 11.05 * unit, h * unit, color)
  }
  brush.box(...at(1.6, 8.6), 16 * unit, 16 * unit, "rgba(0,0,0,0.22)", 1.6 * unit)
  brush.box(...at(1, 8), 16 * unit, 16 * unit, "#107C41", 1.6 * unit)
  brush.line([at(5.6, 12), at(12.4, 20)], "#ffffff", 2.1 * unit)
  brush.line([at(12.4, 12), at(5.6, 20)], "#ffffff", 2.1 * unit)
}

/** Google Maps: a pin in the four colours, 92 by 132. */
const MAPS: readonly [string, string][] = [
  ["#1A73E8", "M60.2 2.2C55.8.8 51 0 46.1 0 32 0 19.3 6.4 10.8 16.5l21.8 18.3L60.2 2.2z"],
  [GOOGLE[1], "M10.8 16.5C4.1 24.5 0 34.9 0 46.1c0 8.7 1.7 15.7 4.6 22l28-33.3-21.8-18.3z"],
  [GOOGLE[0], "M46.2 28.5c9.8 0 17.7 7.9 17.7 17.7 0 4.3-1.6 8.3-4.2 11.4 0 0 13.9-16.6 27.5-32.7-5.6-10.8-15.3-19-27-22.7L32.6 34.8c3.3-3.8 8.1-6.3 13.6-6.3"],
  ["#FBBC04", "M46.2 63.8c-9.8 0-17.7-7.9-17.7-17.7 0-4.3 1.5-8.3 4.1-11.3l-28 33.3c4.8 10.6 12.8 19.2 21 29.9l34.1-40.5c-3.3 3.9-8.1 6.3-13.5 6.3"],
  [GOOGLE[3], "M59.1 109.2c15.4-24.1 33.3-35 33.3-63 0-7.7-1.9-14.9-5.2-21.3L25.6 98c2.6 3.4 5.3 7.3 7.9 11.3 9.4 14.5 6.8 23.1 12.8 23.1s3.4-8.7 12.8-23.2"],
]
/** `size` is its height. */
export function mapsIcon(brush: Brush, x: number, y: number, size: number) {
  for (const [color, data] of MAPS) brush.icon(pathOf(data), x + size * 0.15, y, size, 132.3, color)
}

/** The red pin that marks a place, with its tip at `x`, `y`. */
export function placePin(brush: Brush, x: number, y: number, height: number) {
  const size = height * 1.2
  const [left, top] = [x - size / 2, y - (size * 22) / 24]
  brush.icon(pathOf("M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"), left, top, size, 24, GOOGLE[1])
  brush.circle(x, top + (size * 9) / 24, size * 0.105, "#8C1D18")
}

/** Google Calendar: a page with a border in the four colours. */
export function calendarIcon(brush: Brush, x: number, y: number, size: number) {
  const unit = size / 24
  const part = (px: number, py: number, w: number, h: number, color: string, radius: number | number[] = 0) =>
    brush.box(x + px * unit, y + py * unit, w * unit, h * unit, color, typeof radius === "number" ? radius * unit : radius.map((each) => each * unit))
  part(2, 2, 15.5, 4.5, GOOGLE[0], [2, 0, 0, 0])
  part(2, 6, 4.5, 11.5, GOOGLE[0])
  part(17.5, 2, 4.5, 4.5, "#1967D2", [0, 2, 0, 0])
  part(17.5, 6.5, 4.5, 11, "#FBBC04")
  part(6.5, 17.5, 11, 4.5, GOOGLE[3])
  part(2, 17.5, 4.5, 4.5, "#188038", [0, 0, 0, 2])
  brush.icon(pathOf("M17.5 17.5H22L17.5 22z"), x, y, size, 24, GOOGLE[1])
  part(6.4, 6.4, 11.2, 11.2, "#ffffff")
  brush.text("31", x + 12 * unit, y + 15.2 * unit, '700 $ "Google Sans", Roboto, Arial, sans-serif', 8.6 * unit, GOOGLE[0], "center")
}

/** Adobe Premiere Pro. */
export function premiereIcon(brush: Brush, x: number, y: number, size: number) {
  brush.box(x, y, size, size, "#00005B", size * 0.18)
  brush.text("Pr", x + size * 0.5, y + size * 0.69, "600 $ Inter, sans-serif", size * 0.54, "#9999FF", "center")
}

/** CapCut: two strips that cross, cut off by a black edge. */
export function capcutIcon(brush: Brush, x: number, y: number, size: number, paint: string) {
  const unit = size / 24
  const at = (px: number, py: number) => [x + px * unit, y + py * unit] as const
  const thickness = 2.2 * unit
  brush.line([at(21, 6.5), at(16, 9.2), at(16, 7.5), at(14.2, 5.7), at(4.8, 5.7), at(3, 7.5), at(3, 9), at(21, 17.5)], paint, thickness)
  brush.line([at(21, 6.5), at(3, 15), at(3, 16.5), at(4.8, 18.3), at(14.2, 18.3), at(16, 16.5), at(16, 14.8)], paint, thickness)
}

/** Apple Notes: a lined sheet under a yellow edge. */
export function notesIcon(brush: Brush, x: number, y: number, size: number) {
  if (!brush.sees(x, y, size, size)) return
  const radius = size * 0.235
  brush.box(x, y, size, size, "#FFFFFF", radius)
  const paint = brush.ctx.createLinearGradient(x, y, x, y + size * 0.3)
  paint.addColorStop(0, "#FFD94A")
  paint.addColorStop(1, "#FBBF16")
  brush.box(x, y, size, size * 0.29, paint, [radius, radius, 0, 0])
  for (let dot = 0; dot < 9; dot += 1) brush.circle(x + size * (0.1 + dot * 0.1), y + size * 0.36, size * 0.014, "#B9B9BE")
  for (const row of [0.52, 0.68, 0.84]) brush.box(x + size * 0.12, y + size * row, size * 0.76, size * 0.022, "#C9C9CE")
}
