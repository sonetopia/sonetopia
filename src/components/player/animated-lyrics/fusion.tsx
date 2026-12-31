import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import type { AnimatedThemeProps } from "@/components/player/animated-lyrics/themes"
import { LIGHTER_SCALE } from "@/hooks/use-lighter-stage"
import { useReducedMotion, useRestored, useSize } from "@/hooks/use-stage"
import { lampOf } from "@/lib/cinematic/lamp"
import { useCoverUrl } from "@/lib/covers"
import { buildFilm, shapeOf } from "@/lib/fusion/film"
import { FusionPainter, loadFusionFonts } from "@/lib/fusion/paint"
import { followPlayback, seedOf, subscribeToRoll } from "@/lib/fusion/roll"
import { useStageWindow } from "@/lib/stage-window"
import { loadImage } from "@/lib/video-export/frame-kit"

/** Pixels painted at most, a full HD screen. More is not visibly sharper, only slower. */
const MAX_PIXELS = 1920 * 1080

/** The lyrics typed, searched and sent in the apps everyone knows, in other ones every time. */
export function FusionTheme({ lines, activeIndex, position, track, duration, isLighter }: AnimatedThemeProps) {
  const frameRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [painter] = useState(() => new FusionPainter())
  const view = useStageWindow()
  const size = useSize(frameRef)
  const calm = useReducedMotion()
  const restored = useRestored(canvasRef)
  const coverUrl = useCoverUrl(track)
  const [cover, setCover] = useState<HTMLImageElement | null>(null)
  /** The song whose letters have their fonts loaded. */
  const [readyLines, setReadyLines] = useState<typeof lines | null>(null)
  const seed = useSyncExternalStore(subscribeToRoll, () => seedOf(track.id))

  useEffect(() => followPlayback(track.id, position), [track.id, position])

  useEffect(() => {
    let cancelled = false
    void loadImage(coverUrl ?? undefined).then((image) => {
      if (!cancelled) setCover(image)
    })
    return () => {
      cancelled = true
    }
  }, [coverUrl])

  useEffect(() => {
    let cancelled = false
    const text = `${track.title}${track.artist}${lines.map((line) => line.text).join("")}`
    void loadFusionFonts(text).then(() => {
      if (!cancelled) setReadyLines(lines)
    })
    return () => {
      cancelled = true
    }
  }, [lines, track.title, track.artist])

  useEffect(() => () => painter.release(), [painter])

  // turning a phone brings on the scenes that fit the new shape
  const shape = size && size.width > 0 && size.height > 0 ? shapeOf(size) : null
  const film = useMemo(
    () => (shape ? buildFilm(lines, { title: track.title, artist: track.artist, duration }, shape, seed) : null),
    [lines, track.title, track.artist, duration, shape, seed]
  )

  const isReady = readyLines === lines
  useLayoutEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx || !film || !size || !isReady) return
    const { width, height } = size
    const sharp = Math.min(2, view.devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / (width * height)))
    const pixelRatio = isLighter ? sharp * LIGHTER_SCALE : sharp
    const [w, h] = [Math.round(width * pixelRatio), Math.round(height * pixelRatio)]
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    painter.paint(ctx, { film, time: position, width, height, pixelRatio, cover, tint: lampOf(cover), calm, centreY: 0.48 })
  }, [painter, film, size, position, cover, calm, isReady, isLighter, restored, view])

  return (
    <div ref={frameRef} className="relative h-full w-full overflow-hidden bg-[#0b0d12]">
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 size-full" />
      <p className="sr-only">{lines[activeIndex]?.text}</p>
    </div>
  )
}
