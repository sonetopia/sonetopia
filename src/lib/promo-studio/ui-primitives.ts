import {
  BASE_SCALE,
  PROMO_FONT,
  PROMO_HEIGHT,
  PROMO_MONO,
  PROMO_WIDTH,
  VIEW_H,
  VIEW_W,
  clampCameraToStage,
  remap,
  type CameraState,
  type PromoPalette,
} from "@/lib/promo-studio/palette"

export type PromoAssets = {
  logo: HTMLImageElement | null
}

export type IconName =
  | "panel-left"
  | "library"
  | "search"
  | "download"
  | "x"
  | "check"
  | "circle-check"
  | "loader"
  | "hard-drive-upload"
  | "upload"
  | "file-audio"
  | "file-text"
  | "image-plus"
  | "chevron-down"
  | "trash"
  | "audio-lines"

/** Logical width of the bottom toast; it limits how far the camera can zoom before it crops. */
export const TOAST_WIDTH = 302
/** Breathing room kept between the toast and the frame edge at max zoom (logical px). */
const TOAST_SIDE_MARGIN = 8
/** Highest zoom at which the whole toast still fits the frame width with a margin. */
export const MAX_TOAST_ZOOM = VIEW_W / (TOAST_WIDTH + TOAST_SIDE_MARGIN * 2)

export function beginCameraStage(
  ctx: CanvasRenderingContext2D,
  rawCamera: CameraState,
  palette: PromoPalette
) {
  const cam = clampCameraToStage(rawCamera)
  // Fill outer frame with deep ambient backdrop in case overscan peeks near bottom toast zoom
  ctx.save()
  ctx.fillStyle = palette.mode === "dark" ? "#0f0b09" : "#f3ede5"
  ctx.fillRect(0, 0, PROMO_WIDTH, PROMO_HEIGHT)

  ctx.translate(PROMO_WIDTH / 2, PROMO_HEIGHT / 2)
  ctx.scale(BASE_SCALE * cam.zoom, BASE_SCALE * cam.zoom)
  ctx.translate(-cam.cx, -cam.cy)

  // Phone viewport surface + subtle edge border when overscanning
  // Radius eases in with zoom (a hard switch at a threshold used to pop mid-move)
  const radius = 12 * remap(cam.zoom, 1.1, 1.22)
  ctx.save()
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)"
  ctx.shadowBlur = 28
  ctx.fillStyle = palette.background
  ctx.beginPath()
  ctx.roundRect(0, 0, VIEW_W, VIEW_H, radius)
  ctx.fill()
  ctx.restore()

  ctx.save()
  ctx.beginPath()
  ctx.roundRect(0, 0, VIEW_W, VIEW_H, radius)
  ctx.clip()
}

export function endCameraStage(
  ctx: CanvasRenderingContext2D,
  camera: CameraState,
  palette: PromoPalette,
  focusOverlayAlpha = 0
) {
  ctx.restore() // clip
  ctx.restore() // camera transform

  // Subtle cinematic radial vignette that deepens gently when zooming in
  const strength = (palette.mode === "dark" ? 0.34 : 0.14) + Math.max(0, camera.zoom - 1.05) * 0.22 + focusOverlayAlpha * 0.15
  const grad = ctx.createRadialGradient(
    PROMO_WIDTH * 0.5,
    PROMO_HEIGHT * 0.52,
    PROMO_WIDTH * 0.32,
    PROMO_WIDTH * 0.5,
    PROMO_HEIGHT * 0.5,
    PROMO_HEIGHT * 0.62
  )
  grad.addColorStop(0, "rgba(0, 0, 0, 0)")
  grad.addColorStop(1, `rgba(0, 0, 0, ${Math.min(0.58, strength).toFixed(3)})`)
  ctx.save()
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, PROMO_WIDTH, PROMO_HEIGHT)
  ctx.restore()
}

export function ellipsizeText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text
  let s = text
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1)
  }
  return `${s.trimEnd()}…`
}

export function wrapTwoLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  if (words.length === 0) return [""]
  let line1 = ""
  let idx = 0
  while (idx < words.length) {
    const candidate = line1 ? `${line1} ${words[idx]}` : words[idx]
    if (line1 && ctx.measureText(candidate).width > maxWidth) break
    line1 = candidate
    idx++
  }
  if (idx >= words.length) return [line1]
  const rest = words.slice(idx).join(" ")
  return [line1, ellipsizeText(ctx, rest, maxWidth)]
}

/** Crisp 24x24 Lucide vector icons centered at `(cx, cy)` with pixel diameter `size`. */
export function drawIcon(
  ctx: CanvasRenderingContext2D,
  name: IconName,
  cx: number,
  cy: number,
  size: number,
  color: string,
  strokeWidth = 2,
  spinAngle = 0
) {
  ctx.save()
  ctx.translate(cx, cy)
  if (spinAngle) ctx.rotate(spinAngle)
  const s = size / 24
  ctx.scale(s, s)
  ctx.translate(-12, -12)
  ctx.strokeStyle = color
  ctx.fillStyle = "none"
  ctx.lineWidth = strokeWidth
  ctx.lineCap = "round"
  ctx.lineJoin = "round"

  const strokePath = (d: string) => ctx.stroke(new Path2D(d))

  switch (name) {
    case "panel-left":
      strokePath("M5 3 H19 A2 2 0 0 1 21 5 V19 A2 2 0 0 1 19 21 H5 A2 2 0 0 1 3 19 V5 A2 2 0 0 1 5 3 Z M9 3 V21")
      break
    case "library":
      strokePath("M16 6 L20 20 M12 6 V20 M8 8 V20 M4 4 V20")
      break
    case "search":
      ctx.beginPath()
      ctx.arc(11, 11, 7.5, 0, Math.PI * 2)
      ctx.stroke()
      strokePath("M20.5 20.5 L16.4 16.4")
      break
    case "download":
      strokePath("M12 3 V15 M7 10 L12 15 L17 10 M4 17 V19 A2 2 0 0 0 6 21 H18 A2 2 0 0 0 20 19 V17")
      break
    case "x":
      strokePath("M18 6 L6 18 M6 6 L18 18")
      break
    case "check":
      strokePath("M20 6 L9 17 L4 12")
      break
    case "circle-check":
      ctx.beginPath()
      ctx.arc(12, 12, 9.5, 0, Math.PI * 2)
      ctx.stroke()
      strokePath("M8.5 12.3 L11 14.8 L15.8 9.6")
      break
    case "loader":
      ctx.beginPath()
      ctx.arc(12, 12, 9, -Math.PI * 0.4, Math.PI * 1.15)
      ctx.stroke()
      break
    case "hard-drive-upload":
      strokePath("M16 6 L12 2 L8 6 M12 2 V11 M4 14 H20 A2 2 0 0 1 22 16 V19 A2 2 0 0 1 20 21 H4 A2 2 0 0 1 2 19 V16 A2 2 0 0 1 4 14 Z M6 17.5 H6.01 M10 17.5 H10.01")
      break
    case "upload":
      strokePath("M12 15 V3 M7 8 L12 3 L17 8 M4 17 V19 A2 2 0 0 0 6 21 H18 A2 2 0 0 0 20 19 V17")
      break
    case "file-audio":
      strokePath("M14 2 H6 A2 2 0 0 0 4 4 V20 A2 2 0 0 0 6 22 H18 A2 2 0 0 0 20 20 V8 Z M14 2 V8 H20 M10 17 V12 L15 11 V16")
      ctx.beginPath()
      ctx.arc(8.8, 17, 1.5, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(13.8, 16, 1.5, 0, Math.PI * 2)
      ctx.stroke()
      break
    case "file-text":
      strokePath("M14 2 H6 A2 2 0 0 0 4 4 V20 A2 2 0 0 0 6 22 H18 A2 2 0 0 0 20 20 V8 Z M14 2 V8 H20 M8 13 H16 M8 17 H13")
      break
    case "image-plus":
      strokePath("M13 4 H5 A2 2 0 0 0 3 6 V18 A2 2 0 0 0 5 20 H17 A2 2 0 0 0 19 18 V11 M16 5 H22 M19 2 V8 M3.5 17 L8.5 12 L12.5 16 L15.5 13 L18.5 16.5")
      break
    case "chevron-down":
      strokePath("M6 9 L12 15 L18 9")
      break
    case "trash":
      strokePath("M3 6 H21 M8 6 V4 A1 1 0 0 1 9 3 H15 A1 1 0 0 1 16 4 V6 M19 6 L18.2 19.2 A2 2 0 0 1 16.2 21 H7.8 A2 2 0 0 1 5.8 19.2 L5 6 M10 11 V17 M14 11 V17")
      break
    case "audio-lines":
      strokePath("M3 10 V14 M7.5 6 V18 M12 3 V21 M16.5 7 V17 M21 10 V14")
      break
  }

  ctx.restore()
}

/** Draws the Sonetopia S+soundwave emblem cleanly whether or not the image is loaded. */
export function drawSonetopiaEmblem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  logo: HTMLImageElement | null,
  fallbackColor: string
) {
  if (logo && logo.complete && logo.naturalWidth > 0) {
    ctx.drawImage(logo, x, y, size, size)
    return
  }
  ctx.save()
  ctx.translate(x, y)
  const s = size / 24
  ctx.scale(s, s)
  ctx.strokeStyle = fallbackColor
  ctx.lineCap = "round"
  ctx.lineWidth = 3.2
  ctx.stroke(new Path2D("M6.5 12.5 C6 9 8 6.8 12.5 5.3 L17 3.8 M7 20.2 L11.5 18.7 C16 17.2 18 15 17.5 11.5"))
  ctx.lineWidth = 1.9
  ctx.stroke(new Path2D("M8.6 11.2 V12.8 M10.8 9.8 V14.2 M13 8.5 V15.5 M15.2 10.2 V13.8"))
  ctx.restore()
}

export function drawAppHeader(
  ctx: CanvasRenderingContext2D,
  palette: PromoPalette,
  assets: PromoAssets
) {
  // Sticky header h-14 (56px)
  ctx.save()
  ctx.fillStyle = palette.mode === "dark" ? "rgba(24, 18, 15, 0.92)" : "rgba(255, 253, 250, 0.92)"
  ctx.fillRect(0, 0, VIEW_W, 52)
  ctx.fillStyle = palette.border
  ctx.fillRect(0, 51, VIEW_W, 1)

  drawIcon(ctx, "panel-left", 22, 26, 16, palette.mutedFg, 1.9)
  drawSonetopiaEmblem(ctx, 42, 14, 24, assets.logo, palette.primary)

  ctx.font = `600 14px ${PROMO_FONT}`
  ctx.fillStyle = palette.foreground
  ctx.textAlign = "left"
  ctx.textBaseline = "middle"
  ctx.fillText("Sonetopia", 72, 26.5)

  // Right user avatar circle (NavUser)
  ctx.fillStyle = palette.accent
  ctx.beginPath()
  ctx.arc(VIEW_W - 26, 26, 13, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = palette.border
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = palette.accentFg
  ctx.font = `600 11px ${PROMO_FONT}`
  ctx.textAlign = "center"
  ctx.fillText("L", VIEW_W - 26, 26.5)
  ctx.restore()
}

export function drawPageHeader(
  ctx: CanvasRenderingContext2D,
  y: number,
  palette: PromoPalette
) {
  ctx.save()
  ctx.font = `600 22px ${PROMO_FONT}`
  ctx.fillStyle = palette.foreground
  ctx.textAlign = "left"
  ctx.textBaseline = "middle"
  ctx.fillText("Add audio", 16, y + 15)

  // Outline button: "View library"
  const bw = 104
  const bh = 30
  const bx = VIEW_W - 16 - bw
  const by = y
  drawOutlineBox(ctx, bx, by, bw, bh, 8, palette, false)
  drawIcon(ctx, "library", bx + 16, by + bh / 2, 14, palette.foreground, 1.9)
  ctx.font = `500 12.5px ${PROMO_FONT}`
  ctx.fillStyle = palette.foreground
  ctx.fillText("View library", bx + 28, by + bh / 2 + 0.5)
  ctx.restore()
}

export function drawOutlineBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  palette: PromoPalette,
  hovered = false,
  focused = false
) {
  ctx.save()
  if (focused) {
    ctx.strokeStyle = palette.ringSoft
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.roundRect(x - 0.5, y - 0.5, w + 1, h + 1, r + 1)
    ctx.stroke()
  }
  ctx.fillStyle = hovered
    ? palette.mode === "dark"
      ? "rgba(255,255,255,0.10)"
      : "#f5efe8"
    : palette.inputBg
  ctx.strokeStyle = focused ? palette.ring : palette.inputBorder
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

export function drawPrimaryButton(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  icon: IconName | null,
  palette: PromoPalette,
  options: { disabled?: boolean; pressed?: boolean; hovered?: boolean; spinning?: boolean; spinAngle?: number } = {}
) {
  ctx.save()
  if (options.disabled) ctx.globalAlpha = 0.5
  const dy = options.pressed ? 1 : 0
  ctx.fillStyle = palette.primary
  ctx.beginPath()
  ctx.roundRect(x, y + dy, w, h, 8)
  ctx.fill()
  if (options.hovered && !options.disabled) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)"
    ctx.fill()
  }

  ctx.font = `500 13px ${PROMO_FONT}`
  const textW = ctx.measureText(label).width
  const iconSpace = icon ? 19 : 0
  const startX = x + (w - (textW + iconSpace)) / 2

  if (icon) {
    drawIcon(
      ctx,
      icon,
      startX + 7,
      y + dy + h / 2,
      14.5,
      palette.primaryFg,
      2.1,
      options.spinning ? options.spinAngle ?? 0 : 0
    )
  }
  ctx.fillStyle = palette.primaryFg
  ctx.textAlign = "left"
  ctx.textBaseline = "middle"
  ctx.fillText(label, startX + iconSpace, y + dy + h / 2 + 0.5)
  ctx.restore()
}

export type ToastVisualState = {
  /** 0..1 entrance slide progress */
  progress: number
  kind: "loading" | "success"
  title: string
  description?: string
  actionLabel?: string
  actionHovered?: boolean
  spinAngle?: number
  /** 0..1 morph flash when switching from loading to success */
  successPop?: number
}

/** Exact Sonetopia bottom toast (`src/components/ui/toast.tsx`). */
export function drawSonetopiaToast(
  ctx: CanvasRenderingContext2D,
  palette: PromoPalette,
  state: ToastVisualState,
  anchorY = VIEW_H - 24
) {
  if (state.progress <= 0.001) return
  const w = TOAST_WIDTH
  const h = state.description ? 60 : 48
  const x = (VIEW_W - w) / 2
  const slideOffset = (1 - state.progress) * 76
  const y = anchorY - h + slideOffset

  ctx.save()
  ctx.globalAlpha = Math.min(1, state.progress * 1.25)

  // Deep card shadow + subtle warm ring on success pop
  ctx.save()
  ctx.shadowColor = palette.mode === "dark" ? "rgba(0, 0, 0, 0.62)" : "rgba(35, 22, 12, 0.18)"
  ctx.shadowBlur = 24
  ctx.shadowOffsetY = 8
  ctx.fillStyle = palette.popover
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 16)
  ctx.fill()
  ctx.restore()

  if (state.kind === "success" && (state.successPop ?? 0) > 0) {
    const pop = state.successPop ?? 0
    ctx.strokeStyle = `rgba(244, 151, 82, ${(0.42 * (1 - pop * 0.5)).toFixed(3)})`
    ctx.lineWidth = 1.5
  } else {
    ctx.strokeStyle = palette.borderStrong
    ctx.lineWidth = 1
  }
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 16)
  ctx.stroke()

  // Left status icon
  const iconX = x + 21
  const iconY = y + h / 2
  if (state.kind === "loading") {
    drawIcon(ctx, "loader", iconX, iconY, 16, palette.primary, 2.1, state.spinAngle ?? 0)
  } else {
    const scale = 1 + 0.14 * Math.sin(Math.min(1, state.successPop ?? 1) * Math.PI)
    ctx.save()
    ctx.translate(iconX, iconY)
    ctx.scale(scale, scale)
    ctx.translate(-iconX, -iconY)
    drawIcon(ctx, "circle-check", iconX, iconY, 17, palette.success, 2.1)
    ctx.restore()
  }

  // Right close X + optional "View" action button
  const closeX = x + w - 19
  drawIcon(ctx, "x", closeX, iconY, 13.5, palette.mutedFg, 1.9)

  let textMaxW = w - 62
  if (state.actionLabel) {
    const abw = 44
    const abh = 26
    const abx = closeX - 14 - abw
    const aby = y + (h - abh) / 2
    drawOutlineBox(ctx, abx, aby, abw, abh, 8, palette, state.actionHovered)
    ctx.font = `500 11.5px ${PROMO_FONT}`
    ctx.fillStyle = palette.foreground
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText(state.actionLabel, abx + abw / 2, aby + abh / 2 + 0.5)
    textMaxW -= abw + 10
  }

  // Title & description
  const textX = x + 35
  ctx.textAlign = "left"
  ctx.textBaseline = "middle"
  if (state.description) {
    ctx.font = `600 12.5px ${PROMO_FONT}`
    ctx.fillStyle = palette.foreground
    ctx.fillText(ellipsizeText(ctx, state.title, textMaxW), textX, y + 22.5)

    ctx.font = `400 11.2px ${PROMO_FONT}`
    ctx.fillStyle = palette.mutedFg
    ctx.fillText(ellipsizeText(ctx, state.description, textMaxW), textX, y + 40.5)
  } else {
    ctx.font = `500 13px ${PROMO_FONT}`
    ctx.fillStyle = palette.foreground
    ctx.fillText(ellipsizeText(ctx, state.title, textMaxW), textX, iconY + 0.5)
  }

  ctx.restore()
}

export type DragGhostOptions = {
  fileName: string
  metaText: string
  extBadge: "MP3" | "LRC"
  snippetText?: string
  /** Radians tilt from horizontal velocity */
  tilt?: number
  /** 0..1 scale/opacity for entrance & drop absorption */
  opacity?: number
  scale?: number
  /** Previous position slightly behind for ghost trail shadow */
  trailOffset?: { dx: number; dy: number }
}

/**
 * PC desktop floating dragged-file ghost card (semi-transparent frosted chip + deep elevation
 * shadow + ghost trail, so even on a 9:16 mobile-ratio frame it unmistakably looks like a PC file drag).
 */
export function drawFileDragGhost(
  ctx: CanvasRenderingContext2D,
  cursorX: number,
  cursorY: number,
  palette: PromoPalette,
  opts: DragGhostOptions
) {
  const alpha = opts.opacity ?? 1
  if (alpha <= 0.01) return
  const scale = opts.scale ?? 1
  const tilt = opts.tilt ?? -0.035

  const w = opts.snippetText ? 236 : 222
  const h = opts.snippetText ? 64 : 50
  // Hang centered-below the cursor grab point so neither the pointer nor "+ Copy" covers the filename
  const offsetX = -Math.round(w * 0.44)
  const offsetY = 24

  ctx.save()
  ctx.translate(cursorX, cursorY)
  ctx.scale(scale, scale)
  ctx.rotate(tilt)

  // Secondary translucent motion-ghost trail behind the dragged card
  const trailDx = opts.trailOffset?.dx ?? -7
  const trailDy = opts.trailOffset?.dy ?? -5
  ctx.save()
  ctx.globalAlpha = alpha * 0.28
  ctx.fillStyle = palette.ghostBg
  ctx.strokeStyle = palette.ghostBorder
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(offsetX + trailDx, offsetY + trailDy, w, h, 12)
  ctx.fill()
  ctx.stroke()
  ctx.restore()

  // Main floating dragged file card with deep PC OS drag shadow
  ctx.save()
  ctx.globalAlpha = alpha * 0.91
  ctx.shadowColor = "rgba(0, 0, 0, 0.65)"
  ctx.shadowBlur = 28
  ctx.shadowOffsetX = 0
  ctx.shadowOffsetY = 14
  ctx.fillStyle = palette.ghostBg
  ctx.beginPath()
  ctx.roundRect(offsetX, offsetY, w, h, 12)
  ctx.fill()
  ctx.restore()

  ctx.save()
  ctx.globalAlpha = alpha * 0.94
  ctx.strokeStyle = palette.ghostBorder
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.roundRect(offsetX, offsetY, w, h, 12)
  ctx.stroke()

  // File icon tile on left
  const tileX = offsetX + 10
  const tileY = offsetY + 9
  ctx.fillStyle = opts.extBadge === "MP3" ? palette.accent : palette.secondary
  ctx.beginPath()
  ctx.roundRect(tileX, tileY, 32, 32, 8)
  ctx.fill()
  drawIcon(
    ctx,
    opts.extBadge === "MP3" ? "file-audio" : "file-text",
    tileX + 16,
    tileY + 13,
    14,
    palette.primary,
    2
  )
  ctx.font = `700 7.5px ${PROMO_MONO}`
  ctx.fillStyle = palette.accentFg
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillText(opts.extBadge, tileX + 16, tileY + 26)

  // Filename & size
  const textX = tileX + 40
  const textMaxW = w - 58
  ctx.textAlign = "left"
  ctx.font = `600 12px ${PROMO_FONT}`
  ctx.fillStyle = palette.foreground
  ctx.fillText(ellipsizeText(ctx, opts.fileName, textMaxW), textX, offsetY + 18)

  ctx.font = `400 10.5px ${PROMO_FONT}`
  ctx.fillStyle = palette.mutedFg
  ctx.fillText(ellipsizeText(ctx, opts.metaText, textMaxW), textX, offsetY + 33)

  if (opts.snippetText) {
    ctx.font = `400 9.5px ${PROMO_MONO}`
    ctx.fillStyle = palette.primary
    ctx.fillText(ellipsizeText(ctx, opts.snippetText, w - 22), offsetX + 11, offsetY + 51.5)
  }

  ctx.restore()
  ctx.restore()
}

/** Crisp desktop OS pointer cursor with optional click ripple & `+ Copy` drag pill. */
export function drawDesktopCursor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  palette: PromoPalette,
  options: { clickPulse?: number; draggingCopy?: boolean; opacity?: number } = {}
) {
  const alpha = options.opacity ?? 1
  if (alpha <= 0.01) return

  ctx.save()
  ctx.globalAlpha = alpha

  // Optional subtle click ring pulse
  if ((options.clickPulse ?? 0) > 0 && (options.clickPulse ?? 0) < 1) {
    const p = options.clickPulse ?? 0
    ctx.save()
    ctx.strokeStyle = palette.primary
    ctx.globalAlpha = alpha * (1 - p) * 0.65
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.arc(x, y, 4 + p * 16, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  ctx.translate(x, y)
  const pressScale =
    (options.clickPulse ?? 0) > 0 && (options.clickPulse ?? 0) < 0.35 ? 0.9 : 1
  ctx.scale(pressScale, pressScale)

  const arrow = new Path2D("M 0 0 L 0 17.5 L 4.4 13.4 L 7.5 20.2 L 10.2 19.0 L 7.1 12.2 L 12.6 12.0 Z")
  ctx.save()
  ctx.shadowColor = "rgba(0, 0, 0, 0.48)"
  ctx.shadowBlur = 7
  ctx.shadowOffsetY = 2.5
  ctx.fillStyle = "#111113"
  ctx.fill(arrow)
  ctx.restore()

  ctx.lineWidth = 1.5
  ctx.lineJoin = "round"
  ctx.strokeStyle = "#ffffff"
  ctx.stroke(arrow)
  ctx.fillStyle = "#111113"
  ctx.fill(arrow)

  // PC OS "+ Copy" drag indicator badge beside pointer tip (above the ghost card)
  if (options.draggingCopy) {
    const bx = 13
    const by = 4
    ctx.save()
    ctx.shadowColor = "rgba(0, 0, 0, 0.4)"
    ctx.shadowBlur = 6
    ctx.fillStyle = palette.primary
    ctx.beginPath()
    ctx.roundRect(bx, by, 16, 15, 5)
    ctx.fill()
    ctx.restore()
    ctx.strokeStyle = "#ffffff"
    ctx.lineWidth = 1.1
    ctx.stroke()

    ctx.strokeStyle = palette.primaryFg
    ctx.lineWidth = 1.8
    ctx.lineCap = "round"
    ctx.beginPath()
    ctx.moveTo(bx + 8, by + 4.2)
    ctx.lineTo(bx + 8, by + 10.8)
    ctx.moveTo(bx + 4.7, by + 7.5)
    ctx.lineTo(bx + 11.3, by + 7.5)
    ctx.stroke()
  }

  ctx.restore()
}
