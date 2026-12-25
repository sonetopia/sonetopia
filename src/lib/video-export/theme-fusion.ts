import { lampOf } from "@/lib/cinematic/lamp"
import { buildFilm, shapeOf, type Film } from "@/lib/fusion/film"
import { FusionPainter } from "@/lib/fusion/paint"
import type { LyricLine } from "@/lib/lyrics"
import {
  FRAME_HEIGHT,
  FRAME_WIDTH,
  SAFE_BOTTOM,
  SAFE_TOP,
  SANS,
  drawLogo,
  type FrameInput,
} from "@/lib/video-export/frame-kit"

const films = new WeakMap<LyricLine[], { key: string; film: Film }>()
/** One for the preview and the video, which are never drawn at the same time: it takes a lot of memory. */
const painter = new FusionPainter()

/** Gives the memory back that drawing took. */
export const releaseFusion = () => painter.release()

/** The whole film is worked out once per clip and seed. */
function filmFor({ lines, title, artist, duration, clip, seed = 0 }: FrameInput) {
  const key = [title, artist, duration, clip?.last, clip?.end, seed].join("\n")
  const known = films.get(lines)
  if (known?.key === key) return known.film
  const shape = shapeOf({ width: FRAME_WIDTH, height: FRAME_HEIGHT })
  const film = buildFilm(lines, { title, artist, duration }, shape, seed, clip)
  films.set(lines, { key, film })
  return film
}

/** The same film as on a phone. */
export function drawFusion(ctx: CanvasRenderingContext2D, input: FrameInput) {
  painter.paint(ctx, {
    film: filmFor(input),
    time: input.time,
    width: FRAME_WIDTH,
    height: FRAME_HEIGHT,
    pixelRatio: ctx.canvas.width / FRAME_WIDTH,
    cover: input.assets.cover,
    tint: lampOf(input.assets.cover),
    centreY: (SAFE_TOP + SAFE_BOTTOM) / 2 / FRAME_HEIGHT,
  })

  // the scenes are light as often as dark, so the brand brings its own background. What there is to
  // read is in the upper half
  ctx.font = `600 24px ${SANS}`
  const width = ctx.measureText("Sonetopia").width + 74
  const [left, top, height] = [(FRAME_WIDTH - width) / 2, SAFE_BOTTOM - 50, 50]
  ctx.fillStyle = "rgba(10,10,14,0.62)"
  ctx.beginPath()
  ctx.roundRect(left, top, width, height, height / 2)
  ctx.fill()
  drawLogo(ctx, input.assets.logo, left + 16, top + 10, 30)
  ctx.textAlign = "left"
  ctx.fillStyle = "#ffffff"
  ctx.fillText("Sonetopia", left + 56, top + height / 2 + 1)
}
