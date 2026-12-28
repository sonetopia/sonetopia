import { lampOf } from "@/lib/cinematic/lamp"
import { buildFilm, shapeOf, type Film } from "@/lib/fusion/film"
import { FusionPainter } from "@/lib/fusion/paint"
import type { LyricLine } from "@/lib/lyrics"
import {
  SANS,
  drawLogo,
  type FrameInput,
  type Grid,
} from "@/lib/video-export/frame-kit"

const films = new WeakMap<LyricLine[], { key: string; film: Film }>()
/** One for the preview and the video, which are never drawn at the same time: it takes a lot of memory. */
const painter = new FusionPainter()

/** Gives the memory back that drawing took. */
export const releaseFusion = () => painter.release()

/** The whole film is worked out once per clip, seed and shape: not every scene fits both shapes. */
function filmFor({ lines, title, artist, duration, clip, seed = 0 }: FrameInput, grid: Grid) {
  const shape = shapeOf(grid)
  const key = [title, artist, duration, clip?.last, clip?.end, seed, shape].join("\n")
  const known = films.get(lines)
  if (known?.key === key) return known.film
  const film = buildFilm(lines, { title, artist, duration }, shape, seed, clip)
  films.set(lines, { key, film })
  return film
}

/** The same film as on a screen of that shape. */
export function drawFusion(ctx: CanvasRenderingContext2D, input: FrameInput, grid: Grid) {
  painter.paint(ctx, {
    film: filmFor(input, grid),
    time: input.time,
    width: grid.width,
    height: grid.height,
    pixelRatio: ctx.canvas.width / grid.width,
    cover: input.assets.cover,
    tint: lampOf(input.assets.cover),
    centreY: (grid.top + grid.bottom) / 2 / grid.height,
  })
  if (!input.showLogo) return

  // the scenes are light as often as dark, so the brand brings its own background. What there is to
  // read is in the upper half of a tall video, and anywhere but in the corner of a wide one
  ctx.font = `600 24px ${SANS}`
  const width = ctx.measureText("Sonetopia").width + 74
  const left = grid.wide ? grid.width - width - 36 : (grid.width - width) / 2
  const [top, height] = [grid.bottom - 50, 50]
  ctx.fillStyle = "rgba(10,10,14,0.62)"
  ctx.beginPath()
  ctx.roundRect(left, top, width, height, height / 2)
  ctx.fill()
  drawLogo(ctx, input.assets.logo, left + 16, top + 10, 30)
  ctx.textAlign = "left"
  ctx.fillStyle = "#ffffff"
  ctx.fillText("Sonetopia", left + 56, top + height / 2 + 1)
}
