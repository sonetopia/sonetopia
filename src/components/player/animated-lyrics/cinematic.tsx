import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import type { AnimatedThemeProps } from "@/components/player/animated-lyrics/themes"
import { lampOf } from "@/lib/cinematic/lamp"
import { mosaicOf, type Mosaic } from "@/lib/cinematic/mosaic"
import { CinematicPainter, loadCinematicFonts } from "@/lib/cinematic/paint"
import { buildScene, columnsFor } from "@/lib/cinematic/scene"
import { useCoverUrl } from "@/lib/covers"
import { loadImage } from "@/lib/video-export/frame-kit"

/** Pixels painted at most, about a 1440p screen. More is not visibly sharper, only slower. */
const MAX_PIXELS = 2560 * 1440

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)")
const subscribeToReducedMotion = (onChange: () => void) => {
  const query = reducedMotion()
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}

/** The code theme as a film: a camera moves through the file, lit by nothing but the caret. */
export function CinematicTheme({ lines, activeIndex, position, track }: AnimatedThemeProps) {
  const frameRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [painter] = useState(() => new CinematicPainter())
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  const calm = useSyncExternalStore(subscribeToReducedMotion, () => reducedMotion().matches)
  const coverUrl = useCoverUrl(track)
  const [lamp, setLamp] = useState(() => lampOf(null))
  const [mosaic, setMosaic] = useState<Mosaic | null>(null)
  /** The song whose letters have their fonts loaded. */
  const [readyLines, setReadyLines] = useState<typeof lines | null>(null)

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const observer = new ResizeObserver(() =>
      setSize({ width: frame.clientWidth, height: frame.clientHeight })
    )
    observer.observe(frame)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    let cancelled = false
    void loadImage(coverUrl ?? undefined).then((image) => {
      if (cancelled) return
      setLamp(lampOf(image))
      setMosaic(mosaicOf(image))
    })
    return () => {
      cancelled = true
    }
  }, [coverUrl])

  useEffect(() => {
    let cancelled = false
    const text = `${track.title}${track.artist}${lines.map((line) => line.text).join("")}`
    void loadCinematicFonts(text).then(() => {
      if (!cancelled) setReadyLines(lines)
    })
    return () => {
      cancelled = true
    }
  }, [lines, track.title, track.artist])

  useEffect(() => () => painter.release(), [painter])

  const hasCover = mosaic !== null
  const columns = size ? columnsFor(size.width, size.height) : 0
  const scene = useMemo(
    () =>
      columns > 0
        ? buildScene(
            lines,
            { title: track.title, artist: track.artist, duration: track.duration, hasCover },
            columns
          )
        : null,
    [lines, track.title, track.artist, track.duration, hasCover, columns]
  )

  const isReady = readyLines === lines
  useLayoutEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx || !scene || !size || !size.width || !size.height || !isReady) return
    const { width, height } = size
    const pixelRatio = Math.min(
      2,
      window.devicePixelRatio || 1,
      Math.sqrt(MAX_PIXELS / (width * height))
    )
    const [w, h] = [Math.round(width * pixelRatio), Math.round(height * pixelRatio)]
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    painter.paint(ctx, { scene, time: position, width, height, pixelRatio, lamp, mosaic, calm, centreY: 0.47 })
  }, [painter, scene, size, position, lamp, mosaic, calm, isReady])

  return (
    <div ref={frameRef} className="relative h-full w-full overflow-hidden bg-[#06070c]">
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 size-full" />
      <p className="sr-only">{lines[activeIndex]?.text}</p>
    </div>
  )
}
