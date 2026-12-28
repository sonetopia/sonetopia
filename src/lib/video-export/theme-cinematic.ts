import { lampOf } from "@/lib/cinematic/lamp"
import { mosaicOf } from "@/lib/cinematic/mosaic"
import { CinematicPainter } from "@/lib/cinematic/paint"
import { buildScene, type Scene } from "@/lib/cinematic/scene"
import type { LyricLine } from "@/lib/lyrics"
import {
  SANS,
  drawLogo,
  type FrameInput,
  type Grid,
} from "@/lib/video-export/frame-kit"

const scenes = new WeakMap<LyricLine[], { key: string; scene: Scene }>()
/** One for the preview and the video, which are never drawn at the same time: it takes a lot of memory. */
const painter = new CinematicPainter()

/** Gives the memory back that drawing took. */
export const releaseCinematic = () => painter.release()

type Song = Pick<FrameInput, "lines" | "title" | "artist" | "duration" | "clip"> & { cover: HTMLImageElement | null }

/** The whole film is laid out once per clip; the camera fits it to the shape of the video. */
function sceneFor({ lines, title, artist, duration, clip, cover }: Song) {
  const hasCover = mosaicOf(cover) !== null
  const key = [title, artist, duration, clip?.last, clip?.end, hasCover].join("\n")
  const known = scenes.get(lines)
  if (known?.key === key) return known.scene
  const scene = buildScene(lines, { title, artist, duration, hasCover }, Infinity, clip)
  scenes.set(lines, { key, scene })
  return scene
}

/** Seconds into the song at which the film of a clip is over, with the terminal it ends in. */
export const cinematicEnd = (song: Song) => sceneFor(song).end

/** Code filmed by a moving camera; the same picture as on screen. */
export function drawCinematic(ctx: CanvasRenderingContext2D, input: FrameInput, grid: Grid) {
  painter.paint(ctx, {
    scene: sceneFor({ ...input, cover: input.assets.cover }),
    time: input.time,
    width: grid.width,
    height: grid.height,
    pixelRatio: ctx.canvas.width / grid.width,
    lamp: lampOf(input.assets.cover),
    mosaic: mosaicOf(input.assets.cover),
    centreY: (grid.top + grid.bottom) / 2 / grid.height,
  })

  if (!input.showLogo) return
  // the code fades out towards the brand instead of running behind it
  const y = grid.top + (grid.wide ? 14 : 26)
  const shade = ctx.createLinearGradient(0, y, 0, y + 110)
  shade.addColorStop(0, "rgba(5,6,11,0.88)")
  shade.addColorStop(1, "rgba(5,6,11,0)")
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, grid.width, y + 110)

  ctx.font = `600 26px ${SANS}`
  const left = (grid.width - 34 - 12 - ctx.measureText("Sonetopia").width) / 2
  drawLogo(ctx, input.assets.logo, left, y - 17, 34)
  ctx.textAlign = "left"
  ctx.fillStyle = "rgba(255,255,255,0.82)"
  ctx.fillText("Sonetopia", left + 46, y + 1)
}
