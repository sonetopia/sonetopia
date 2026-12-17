export type PromoThemeMode = "dark" | "light"

export type PromoPalette = {
  mode: PromoThemeMode
  background: string
  foreground: string
  card: string
  popover: string
  primary: string
  primaryFg: string
  primaryGlow: string
  primarySoft: string
  primaryRing: string
  secondary: string
  muted: string
  mutedFg: string
  accent: string
  accentFg: string
  border: string
  borderStrong: string
  inputBg: string
  inputBorder: string
  ring: string
  ringSoft: string
  ghostBg: string
  ghostBorder: string
  success: string
}

export const PROMO_PALETTES: Record<PromoThemeMode, PromoPalette> = {
  dark: {
    mode: "dark",
    background: "#18120f",
    foreground: "#f5f1ea",
    card: "#241c17",
    popover: "#281f19",
    primary: "#f49752",
    primaryFg: "#26160e",
    primaryGlow: "rgba(244, 151, 82, 0.28)",
    primarySoft: "rgba(244, 151, 82, 0.11)",
    primaryRing: "rgba(244, 151, 82, 0.38)",
    secondary: "#332922",
    muted: "#332922",
    mutedFg: "#ada397",
    accent: "#463021",
    accentFg: "#ffdcbd",
    border: "rgba(255, 255, 255, 0.11)",
    borderStrong: "rgba(255, 255, 255, 0.20)",
    inputBg: "rgba(255, 255, 255, 0.05)",
    inputBorder: "rgba(255, 255, 255, 0.16)",
    ring: "#cf8d60",
    ringSoft: "rgba(207, 141, 96, 0.34)",
    ghostBg: "rgba(38, 29, 24, 0.90)",
    ghostBorder: "rgba(244, 151, 82, 0.42)",
    success: "#34d399",
  },
  light: {
    mode: "light",
    background: "#fffdfa",
    foreground: "#2e241d",
    card: "#ffffff",
    popover: "#ffffff",
    primary: "#d46420",
    primaryFg: "#fffbf4",
    primaryGlow: "rgba(212, 100, 32, 0.22)",
    primarySoft: "rgba(212, 100, 32, 0.09)",
    primaryRing: "rgba(212, 100, 32, 0.32)",
    secondary: "#fcf0e2",
    muted: "#f8f2eb",
    mutedFg: "#776559",
    accent: "#fee9d5",
    accentFg: "#5f2d15",
    border: "#e8e0d7",
    borderStrong: "#d6cabd",
    inputBg: "#ffffff",
    inputBorder: "#e2d8cd",
    ring: "#de8f57",
    ringSoft: "rgba(222, 143, 87, 0.32)",
    ghostBg: "rgba(255, 253, 250, 0.92)",
    ghostBorder: "rgba(212, 100, 32, 0.38)",
    success: "#10b981",
  },
}

/** Output resolution: Full HD 9:16 vertical reel. */
export const PROMO_WIDTH = 1080
export const PROMO_HEIGHT = 1920
export const PROMO_FPS = 60

/** Logical mobile CSS viewport mapped onto 1080×1920 (2.88× Retina scale). */
export const VIEW_W = 375
export const VIEW_H = 666.6667
export const BASE_SCALE = PROMO_WIDTH / VIEW_W

export const PROMO_FONT = '"Geist Variable", "Geist", system-ui, -apple-system, sans-serif'
export const PROMO_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace'

export function clamp01(t: number) {
  return t < 0 ? 0 : t > 1 ? 1 : t
}

export function remap(value: number, inStart: number, inEnd: number) {
  if (inEnd <= inStart) return value >= inEnd ? 1 : 0
  return clamp01((value - inStart) / (inEnd - inStart))
}

export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

export function easeOutCubic(t: number) {
  const u = 1 - clamp01(t)
  return 1 - u * u * u
}

export function easeInOutCubic(t: number) {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

export function easeOutQuint(t: number) {
  const u = 1 - clamp01(t)
  return 1 - u * u * u * u * u
}

/** Gentle spring overshoot for toast & drop entrances. */
export function easeOutBack(t: number, overshoot = 1.15) {
  const x = clamp01(t) - 1
  return 1 + (overshoot + 1) * x * x * x + overshoot * x * x
}

export type CameraState = {
  /** Logical viewport X coordinate placed at the center of the output frame. */
  cx: number
  /** Logical viewport Y coordinate placed at the center of the output frame. */
  cy: number
  /** Zoom multiplier (1 = full 375×667 screen visible). */
  zoom: number
}

export type CameraKeyframe = CameraState & {
  time: number
  ease?: (t: number) => number
}

/** Zoom is perceived multiplicatively, so blend it in log space (constant-rate zoom feel). */
function lerpZoom(a: number, b: number, t: number) {
  return Math.exp(lerp(Math.log(a), Math.log(b), t))
}

/** Raw (un-smoothed) camera target path described by keyframes. */
export function evaluateCamera(keyframes: readonly CameraKeyframe[], time: number): CameraState {
  if (keyframes.length === 0) return { cx: VIEW_W / 2, cy: VIEW_H / 2, zoom: 1 }
  if (time <= keyframes[0].time) return keyframes[0]
  for (let i = 0; i < keyframes.length - 1; i++) {
    const a = keyframes[i]
    const b = keyframes[i + 1]
    if (time <= b.time) {
      const raw = remap(time, a.time, b.time)
      const t = (b.ease ?? easeInOutCubic)(raw)
      return {
        cx: lerp(a.cx, b.cx, t),
        cy: lerp(a.cy, b.cy, t),
        zoom: lerpZoom(a.zoom, b.zoom, t),
      }
    }
  }
  return keyframes[keyframes.length - 1]
}

/**
 * Runs a camera target path through a critically damped spring, like a camera operator
 * following a shot list: motion eases in and out with no velocity jumps at keyframes,
 * and discontinuities in the target are absorbed instead of popping on screen.
 *
 * Pure function of `time` (integrated from t=0 each call), so preview scrubbing and
 * frame-by-frame export always agree.
 *
 * @param smoothTime approx. seconds to close ~60% of a step change (Unity-style SmoothDamp)
 */
export function smoothCamera(
  target: (t: number) => CameraState,
  time: number,
  smoothTime: number | ((t: number) => number) = 0.45
): CameraState {
  const DT = 1 / 120
  const first = clampCameraToStage(target(0))
  let x = first.cx
  let y = first.cy
  let z = Math.log(first.zoom)
  let vx = 0
  let vy = 0
  let vz = 0

  const step = (tau: number, dt: number) => {
    const goal = clampCameraToStage(target(tau))
    const st = typeof smoothTime === "function" ? smoothTime(tau) : smoothTime
    const w = 2 / Math.max(0.05, st)
    const e = Math.exp(-w * dt)
    // Exact critically damped step for a constant goal over dt
    const dx = x - goal.cx
    const tx = vx + w * dx
    x = goal.cx + (dx + tx * dt) * e
    vx = (vx - w * tx * dt) * e

    const dy = y - goal.cy
    const ty = vy + w * dy
    y = goal.cy + (dy + ty * dt) * e
    vy = (vy - w * ty * dt) * e

    const gz = Math.log(goal.zoom)
    const dz = z - gz
    const tz = vz + w * dz
    z = gz + (dz + tz * dt) * e
    vz = (vz - w * tz * dt) * e
  }

  let tau = 0
  while (tau + DT < time) {
    tau += DT
    step(tau, DT)
  }
  if (time > tau) step(time, time - tau)

  return { cx: x, cy: y, zoom: Math.exp(z) }
}

/** Clamps camera center so horizontal phone edges never crop awkwardly into empty void. */
export function clampCameraToStage(cam: CameraState, allowOverscanY = 14): CameraState {
  const halfW = VIEW_W / (2 * cam.zoom)
  const halfH = VIEW_H / (2 * cam.zoom)
  const minX = halfW
  const maxX = VIEW_W - halfW
  const minY = halfH
  const maxY = VIEW_H - halfH + allowOverscanY
  return {
    zoom: cam.zoom,
    cx: minX > maxX ? VIEW_W / 2 : Math.min(maxX, Math.max(minX, cam.cx)),
    cy: minY > maxY ? VIEW_H / 2 : Math.min(maxY, Math.max(minY, cam.cy)),
  }
}

export type Point = { x: number; y: number }

/** Smooth cubic Bézier curve for natural human mouse trajectories. */
export function cubicPoint(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = clamp01(t)
  const m = 1 - u
  return {
    x: m * m * m * p0.x + 3 * m * m * u * p1.x + 3 * m * u * u * p2.x + u * u * u * p3.x,
    y: m * m * m * p0.y + 3 * m * m * u * p1.y + 3 * m * u * u * p2.y + u * u * u * p3.y,
  }
}
