import {
  PROMO_FONT,
  PROMO_PALETTES,
  VIEW_H,
  VIEW_W,
  clamp01,
  cubicPoint,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  evaluateCamera,
  remap,
  smoothCamera,
  type CameraKeyframe,
  type CameraState,
  type Point,
  type PromoPalette,
  type PromoThemeMode,
} from "@/lib/promo-studio/palette"
import {
  beginCameraStage,
  drawAppHeader,
  drawDesktopCursor,
  drawIcon,
  drawOutlineBox,
  drawPageHeader,
  drawPrimaryButton,
  drawSonetopiaToast,
  ellipsizeText,
  endCameraStage,
  MAX_TOAST_ZOOM,
  TOAST_WIDTH,
  wrapTwoLines,
  type PromoAssets,
} from "@/lib/promo-studio/ui-primitives"

export type SearchSceneConfig = {
  theme: PromoThemeMode
  query: string
  resultTitle: string
  artist: string
  durationLabel: string
  sourceLabel: string
  /** Duration of the loading toast in seconds ("sebentar saja"). */
  loadingSeconds: number
  /** Final zoom multiplier on the success toast. Capped at MAX_TOAST_ZOOM so the toast never crops. */
  toastZoom: number
  totalDuration: number
}

export const DEFAULT_SEARCH_CONFIG: SearchSceneConfig = {
  theme: "dark",
  query: "Merry Christmas, Please Don't Call",
  resultTitle: "Merry Christmas, Please Don't Call",
  artist: "Bleachers",
  durationLabel: "3:59",
  sourceLabel: "YouTube Music",
  loadingSeconds: 0.8,
  toastZoom: 1.17,
  totalDuration: 9.5,
}

export const MIN_TOAST_ZOOM = 1.0

/** Timeline beats (seconds) shared by the renderer, the camera and the studio UI. */
export function searchTimeline(config: SearchSceneConfig) {
  const tClickImport = 4.85
  return {
    tClickInput: 0.52,
    tTypeStart: 0.62,
    tTypeEnd: 2.75,
    tSearchLoad: 3.05,
    tResultsReady: 3.55,
    tClickImport,
    tSuccess: tClickImport + Math.max(0.35, config.loadingSeconds),
  }
}

export function searchBeats(config: SearchSceneConfig) {
  const t = searchTimeline(config)
  return [
    { label: "Typing", t: 1.5 },
    { label: "Results", t: 4.1 },
    { label: "Loading Toast", t: t.tClickImport + 0.3 },
    { label: "Toast Zoom", t: t.tSuccess + 1.0 },
  ]
}

/**
 * Camera for scene 1: a shot list (raw target) run through a damped spring.
 * Exported separately from the renderer so its motion can be unit-tested.
 */
export function searchCameraAt(time: number, config: SearchSceneConfig): CameraState {
  const { tClickImport, tSuccess } = searchTimeline(config)
  const toastZoom = Math.min(MAX_TOAST_ZOOM, Math.max(MIN_TOAST_ZOOM, config.toastZoom))
  // Bottom-anchored framing: cy is clamped to the stage so the toast sits low in frame
  const BOTTOM = VIEW_H
  const loadingZoom = Math.min(1.12, toastZoom)
  const arriveZoom = toastZoom * 0.985

  const shots: CameraKeyframe[] = [
    { time: 0.0, cx: 187.5, cy: 325, zoom: 1.02 },
    { time: 0.65, cx: 187.5, cy: 255, zoom: 1.1 },
    { time: 2.75, cx: 187.5, cy: 258, zoom: 1.11 },
    { time: 3.65, cx: 187.5, cy: 320, zoom: 1.04 },
    { time: tClickImport, cx: 204, cy: 332, zoom: 1.08 },
    // Loading toast slides in: drift down toward it
    { time: Math.min(tClickImport + 0.4, tSuccess - 0.02), cx: 187.5, cy: BOTTOM, zoom: loadingZoom },
    // Success: hold the framing, then a slow push-in that keeps going to the last frame
    { time: tSuccess, cx: 187.5, cy: BOTTOM, zoom: loadingZoom },
    { time: tSuccess + 0.35, cx: 187.5, cy: BOTTOM, zoom: arriveZoom },
    { time: Math.max(config.totalDuration, tSuccess + 0.4), cx: 187.5, cy: BOTTOM, zoom: toastZoom },
  ]

  return smoothCamera(
    (t) => evaluateCamera(shots, t),
    time,
    // Slightly slower settle once the toast takes over so the push-in feels deliberate
    (t) => (t >= tSuccess ? 0.55 : 0.4)
  )
}

/** Deterministic human typing progress with slight cadence variation on punctuation/spaces. */
function typedCharacters(text: string, progress: number): string {
  if (progress <= 0) return ""
  if (progress >= 1) return text
  const weights: number[] = []
  let total = 0
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const prev = i > 0 ? text[i - 1] : ""
    let w: number
    if (prev === ",") w = 2.6
    else if (prev === " ") w = 1.45
    else if (ch === "'") w = 1.25
    else w = 0.82 + ((i * 37) % 5) * 0.09
    weights.push(w)
    total += w
  }
  const target = progress * total
  let acc = 0
  for (let i = 0; i < text.length; i++) {
    acc += weights[i]
    if (acc >= target) return text.slice(0, i + 1)
  }
  return text
}

/** Moody December night bokeh cover thumbnail for Bleachers search results. */
function drawMoodyCoverThumb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  variant: 0 | 1 | 2
) {
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 6)
  ctx.clip()

  const bg = ctx.createLinearGradient(x, y, x + w, y + h)
  if (variant === 0) {
    bg.addColorStop(0, "#151d2a")
    bg.addColorStop(0.55, "#231a1b")
    bg.addColorStop(1, "#3b2217")
  } else if (variant === 1) {
    bg.addColorStop(0, "#1c181d")
    bg.addColorStop(1, "#2f211a")
  } else {
    bg.addColorStop(0, "#131920")
    bg.addColorStop(1, "#2a201b")
  }
  ctx.fillStyle = bg
  ctx.fillRect(x, y, w, h)

  // Warm out-of-focus December streetlight bokeh circles
  const bokeh =
    variant === 0
      ? [
          { rx: 0.26, ry: 0.42, r: 12, c: "rgba(244, 151, 82, 0.34)" },
          { rx: 0.68, ry: 0.35, r: 16, c: "rgba(255, 196, 132, 0.24)" },
          { rx: 0.52, ry: 0.65, r: 9, c: "rgba(235, 112, 75, 0.28)" },
          { rx: 0.82, ry: 0.72, r: 7, c: "rgba(135, 178, 235, 0.20)" },
        ]
      : [
          { rx: 0.35, ry: 0.48, r: 13, c: "rgba(244, 151, 82, 0.25)" },
          { rx: 0.72, ry: 0.52, r: 10, c: "rgba(255, 210, 160, 0.18)" },
        ]

  for (const b of bokeh) {
    const g = ctx.createRadialGradient(x + w * b.rx, y + h * b.ry, 0, x + w * b.rx, y + h * b.ry, b.r)
    g.addColorStop(0, b.c)
    g.addColorStop(1, "rgba(0,0,0,0)")
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x + w * b.rx, y + h * b.ry, b.r, 0, Math.PI * 2)
    ctx.fill()
  }

  // Subtle horizon / silhouette bar
  ctx.fillStyle = "rgba(10, 8, 9, 0.48)"
  ctx.fillRect(x, y + h * 0.72, w, h * 0.28)
  ctx.restore()
}

function drawSkeletonRows(
  ctx: CanvasRenderingContext2D,
  cardX: number,
  startY: number,
  cardW: number,
  palette: PromoPalette,
  time: number
) {
  const pulse = 0.55 + 0.35 * Math.sin(time * 8.5)
  for (let i = 0; i < 3; i++) {
    const ry = startY + i * 68
    if (i > 0) {
      ctx.fillStyle = palette.border
      ctx.fillRect(cardX, ry, cardW, 1)
    }
    ctx.save()
    ctx.globalAlpha = pulse
    ctx.fillStyle = palette.muted
    ctx.beginPath()
    ctx.roundRect(cardX + 12, ry + 10, 82, 46, 6)
    ctx.fill()

    ctx.beginPath()
    ctx.roundRect(cardX + 104, ry + 15, 138 - i * 16, 12, 4)
    ctx.fill()

    ctx.beginPath()
    ctx.roundRect(cardX + 104, ry + 34, 78, 9, 4)
    ctx.fill()

    ctx.beginPath()
    ctx.roundRect(cardX + cardW - 72, ry + 20, 60, 26, 7)
    ctx.fill()
    ctx.restore()
  }
}

export function drawSearchImportScene(
  ctx: CanvasRenderingContext2D,
  time: number,
  config: SearchSceneConfig,
  assets: PromoAssets
) {
  const palette = PROMO_PALETTES[config.theme]

  const {
    tClickInput,
    tTypeStart,
    tTypeEnd,
    tSearchLoad,
    tResultsReady,
    tClickImport,
    tSuccess,
  } = searchTimeline(config)
  const camera = searchCameraAt(time, config)

  beginCameraStage(ctx, camera, palette)

  // 1. Page Header & OnlineImport Card
  const mainY = 68
  drawPageHeader(ctx, mainY, palette)

  const cardX = 16
  const cardY = mainY + 46
  const cardW = VIEW_W - 32

  const isTyping = time >= tTypeStart && time < tResultsReady
  const inputFocused = time >= tClickInput && time < tClickImport - 0.35
  const typed = time < tTypeStart ? "" : typedCharacters(config.query, remap(time, tTypeStart, tTypeEnd))
  const showSkeletons = time >= tSearchLoad && time < tResultsReady
  const showResults = time >= tResultsReady
  const isImporting = time >= tClickImport && time < tSuccess
  const isImported = time >= tSuccess

  const resultsHeight = showSkeletons ? 3 * 68 : showResults ? 3 * 72 + 34 : 0
  const formHeight = 196
  const totalCardH = formHeight + resultsHeight

  // Card container
  ctx.save()
  ctx.fillStyle = palette.card
  ctx.strokeStyle = palette.border
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(cardX, cardY, cardW, totalCardH, 12)
  ctx.fill()
  ctx.stroke()

  // Card intro text
  const padX = cardX + 14
  ctx.textAlign = "left"
  ctx.textBaseline = "middle"
  ctx.font = `500 13.5px ${PROMO_FONT}`
  ctx.fillStyle = palette.foreground
  ctx.fillText("Search or paste a link", padX, cardY + 22)

  ctx.font = `400 11.2px ${PROMO_FONT}`
  ctx.fillStyle = palette.mutedFg
  ctx.fillText("Find a song by name, or paste a link to add its audio", padX, cardY + 41)
  ctx.fillText("to your library. Powered by yt-dlp.", padX, cardY + 56)

  // Search Input
  const inX = padX
  const inY = cardY + 74
  const inW = cardW - 28
  const inH = 34
  drawOutlineBox(ctx, inX, inY, inW, inH, 8, palette, false, inputFocused)
  drawIcon(ctx, "search", inX + 15, inY + inH / 2, 14, palette.mutedFg, 1.9)

  ctx.save()
  ctx.beginPath()
  ctx.rect(inX + 28, inY, inW - 54, inH)
  ctx.clip()
  ctx.font = `400 13px ${PROMO_FONT}`
  ctx.textAlign = "left"
  ctx.textBaseline = "middle"
  if (!typed) {
    ctx.fillStyle = palette.mutedFg
    ctx.fillText("Song, artist, or https://…", inX + 30, inY + inH / 2 + 0.5)
  } else {
    ctx.fillStyle = palette.foreground
    const textW = ctx.measureText(typed).width
    const maxVisibleW = inW - 60
    const scrollShift = Math.max(0, textW - maxVisibleW)
    ctx.fillText(typed, inX + 30 - scrollShift, inY + inH / 2 + 0.5)

    // Blinking amber caret while focused
    if (inputFocused && (isTyping || Math.floor(time * 2.2) % 2 === 0)) {
      ctx.fillStyle = palette.primary
      ctx.fillRect(inX + 31 + textW - scrollShift, inY + 8, 1.5, inH - 16)
    }
  }
  ctx.restore()

  if (typed) {
    drawIcon(ctx, "x", inX + inW - 15, inY + inH / 2, 13, palette.mutedFg, 1.9)
  }

  // Full-width Search button (mobile flex-col layout in OnlineImport.tsx)
  const btnY = inY + inH + 10
  drawPrimaryButton(
    ctx,
    inX,
    btnY,
    inW,
    33,
    showSkeletons ? "Searching..." : "Search",
    "search",
    palette,
    { disabled: typed.length === 0 }
  )

  // "Use thumbnail as cover" checkbox
  const cbY = btnY + 46
  ctx.fillStyle = palette.primary
  ctx.beginPath()
  ctx.roundRect(inX, cbY, 15, 15, 4)
  ctx.fill()
  drawIcon(ctx, "check", inX + 7.5, cbY + 7.5, 10.5, palette.primaryFg, 2.5)
  ctx.font = `400 12px ${PROMO_FONT}`
  ctx.fillStyle = palette.foreground
  ctx.textAlign = "left"
  ctx.textBaseline = "middle"
  ctx.fillText("Use thumbnail as cover", inX + 23, cbY + 8)

  // Search Results section
  const resStartY = cardY + formHeight
  if (showSkeletons) {
    ctx.fillStyle = palette.border
    ctx.fillRect(cardX, resStartY, cardW, 1)
    drawSkeletonRows(ctx, cardX, resStartY, cardW, palette, time)
  } else if (showResults) {
    const enterAlpha = easeOutCubic(remap(time, tResultsReady, tResultsReady + 0.26))
    ctx.save()
    ctx.globalAlpha = enterAlpha
    ctx.fillStyle = palette.border
    ctx.fillRect(cardX, resStartY, cardW, 1)

    const rows = [
      {
        title: config.resultTitle,
        uploader: config.artist,
        dur: config.durationLabel,
        source: config.sourceLabel,
        primary: true,
        variant: 0 as const,
      },
      {
        title: `${config.resultTitle} (Live at Electric Lady)`,
        uploader: config.artist,
        dur: "4:12",
        source: "YouTube",
        primary: false,
        variant: 1 as const,
      },
      {
        title: `${config.artist} — ${config.resultTitle} (Official Audio)`,
        uploader: config.artist,
        dur: "4:01",
        source: "YouTube",
        primary: false,
        variant: 2 as const,
      },
    ]

    rows.forEach((row, idx) => {
      const ry = resStartY + idx * 72
      if (idx > 0) {
        ctx.fillStyle = palette.border
        ctx.fillRect(cardX, ry, cardW, 1)
      }

      drawMoodyCoverThumb(ctx, cardX + 11, ry + 12, 82, 46, row.variant)

      const tx = cardX + 102
      const btnW = row.primary && isImported ? 48 : 66
      const textMaxW = cardW - 102 - btnW - 22

      ctx.font = `500 12.5px ${PROMO_FONT}`
      ctx.fillStyle = palette.foreground
      ctx.textAlign = "left"
      ctx.textBaseline = "middle"
      const lines = wrapTwoLines(ctx, row.title, textMaxW)
      if (lines.length === 1) {
        ctx.fillText(lines[0], tx, ry + 24)
      } else {
        ctx.fillText(lines[0], tx, ry + 19)
        ctx.fillText(lines[1], tx, ry + 34)
      }

      // Meta row: artist · duration + source badge (+ In library badge when done!)
      const metaY = lines.length === 1 ? ry + 43 : ry + 51
      ctx.font = `400 10.5px ${PROMO_FONT}`
      ctx.fillStyle = palette.mutedFg
      const metaStr = `${row.uploader} · ${row.dur}`
      ctx.fillText(ellipsizeText(ctx, metaStr, 108), tx, metaY)
      const metaW = Math.min(108, ctx.measureText(metaStr).width)

      // Source badge
      const bX = tx + metaW + 6
      ctx.font = `500 9.5px ${PROMO_FONT}`
      const badgeLabel = row.primary && isImported ? "In library" : row.source
      const bw = ctx.measureText(badgeLabel).width + (row.primary && isImported ? 20 : 12)
      ctx.fillStyle = row.primary && isImported ? "transparent" : palette.secondary
      ctx.strokeStyle = palette.borderStrong
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.roundRect(bX, metaY - 8, bw, 16, 99)
      if (row.primary && isImported) ctx.stroke()
      else ctx.fill()

      if (row.primary && isImported) {
        drawIcon(ctx, "check", bX + 8, metaY, 9.5, palette.success, 2.3)
        ctx.fillStyle = palette.foreground
        ctx.fillText(badgeLabel, bX + 15, metaY + 0.5)
      } else {
        ctx.fillStyle = palette.foreground
        ctx.fillText(badgeLabel, bX + 6, metaY + 0.5)
      }

      // Action button on right: Import / Spinner / Open
      const actX = cardX + cardW - 11 - btnW
      const actY = ry + 22
      const actH = 27
      const importHover = row.primary && time >= 4.45 && time < tClickImport
      const importPress = row.primary && time >= tClickImport - 0.04 && time < tClickImport + 0.12

      if (row.primary && isImported) {
        ctx.font = `500 12px ${PROMO_FONT}`
        ctx.fillStyle = palette.mutedFg
        ctx.textAlign = "center"
        ctx.fillText("Open", actX + btnW / 2, actY + actH / 2 + 0.5)
      } else {
        drawOutlineBox(
          ctx,
          actX,
          actY + (importPress ? 1 : 0),
          btnW,
          actH,
          7,
          palette,
          importHover
        )
        if (row.primary && isImporting) {
          drawIcon(ctx, "loader", actX + 15, actY + actH / 2, 12.5, palette.primary, 2.1, time * 8)
          ctx.font = `500 11px ${PROMO_FONT}`
          ctx.fillStyle = palette.mutedFg
          ctx.textAlign = "left"
          ctx.fillText("Add…", actX + 25, actY + actH / 2 + 0.5)
        } else {
          drawIcon(ctx, "download", actX + 14, actY + actH / 2 + (importPress ? 1 : 0), 12.5, palette.foreground, 1.9)
          ctx.font = `500 11.5px ${PROMO_FONT}`
          ctx.fillStyle = palette.foreground
          ctx.textAlign = "left"
          ctx.fillText("Import", actX + 24, actY + actH / 2 + 0.5 + (importPress ? 1 : 0))
        }
      }
    })

    // Footer row
    const footY = resStartY + 3 * 72
    ctx.fillStyle = palette.border
    ctx.fillRect(cardX, footY, cardW, 1)
    ctx.font = `400 11px ${PROMO_FONT}`
    ctx.fillStyle = palette.mutedFg
    ctx.textAlign = "center"
    ctx.fillText("Load more", cardX + cardW / 2, footY + 17)
    ctx.restore()
  }

  // Divider + glimpsed UploadForm below when card is compact
  const sepY = cardY + totalCardH + 18
  if (sepY < VIEW_H) {
    ctx.fillStyle = palette.border
    ctx.fillRect(16, sepY, 92, 1)
    ctx.fillRect(VIEW_W - 16 - 92, sepY, 92, 1)
    ctx.font = `400 11px ${PROMO_FONT}`
    ctx.fillStyle = palette.mutedFg
    ctx.textAlign = "center"
    ctx.textBaseline = "middle"
    ctx.fillText("or upload from your device", VIEW_W / 2, sepY)

    const dropY = sepY + 18
    ctx.save()
    ctx.strokeStyle = palette.borderStrong
    ctx.setLineDash([4, 4])
    ctx.fillStyle = palette.mode === "dark" ? "rgba(36, 28, 23, 0.55)" : "rgba(255, 255, 255, 0.65)"
    ctx.beginPath()
    ctx.roundRect(16, dropY, VIEW_W - 32, 128, 12)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }

  ctx.restore() // card save

  // Subtle focus dim over background page when zoomed onto toast so the toast gleams cinematically
  const toastFocusDim = easeInOutCubic(remap(time, tSuccess - 0.1, tSuccess + 0.65))
  if (toastFocusDim > 0.01) {
    ctx.save()
    ctx.fillStyle = `rgba(10, 7, 5, ${(toastFocusDim * 0.36).toFixed(3)})`
    ctx.fillRect(0, 52, VIEW_W, VIEW_H - 52)
    ctx.restore()
  }

  // Sticky top AppShell header
  drawAppHeader(ctx, palette, assets)

  // Bottom Notification Toast (loading -> success morph!)
  if (time >= tClickImport) {
    const enter = clamp01(easeOutBack(remap(time, tClickImport, tClickImport + 0.42), 1.05))
    const viewHover = time >= tSuccess + 1.85
    if (time < tSuccess) {
      drawSonetopiaToast(ctx, palette, {
        progress: enter,
        kind: "loading",
        title: "Adding to your library…",
        description: config.resultTitle,
        spinAngle: time * 8.5,
      })
    } else {
      drawSonetopiaToast(ctx, palette, {
        progress: 1,
        kind: "success",
        title: "Added to your library",
        description: config.resultTitle,
        actionLabel: "View",
        actionHovered: viewHover,
        successPop: remap(time, tSuccess, tSuccess + 0.45),
      })
    }
  }

  // Desktop cursor trajectory
  const inputTarget = { x: 138, y: cardY + 92 }
  const idleRight = { x: 268, y: cardY + 108 }
  const importBtnPos = { x: cardX + cardW - 44, y: resStartY + 36 }
  const toastViewPos = { x: (VIEW_W + TOAST_WIDTH) / 2 - 19 - 14 - 22, y: VIEW_H - 24 - 30 }

  let cursor: Point
  if (time < tClickInput) {
    cursor = cubicPoint(
      { x: 305, y: 275 },
      { x: 250, y: 225 },
      { x: 185, y: cardY + 88 },
      inputTarget,
      easeOutCubic(remap(time, 0.05, tClickInput))
    )
  } else if (time < tResultsReady + 0.15) {
    cursor = cubicPoint(
      inputTarget,
      { x: 190, y: cardY + 95 },
      { x: 245, y: cardY + 102 },
      idleRight,
      easeInOutCubic(remap(time, tClickInput + 0.25, tTypeEnd))
    )
  } else if (time < tClickImport + 0.35) {
    cursor = cubicPoint(
      idleRight,
      { x: 292, y: cardY + 150 },
      { x: 325, y: resStartY + 10 },
      importBtnPos,
      easeInOutCubic(remap(time, tResultsReady + 0.15, tClickImport - 0.12))
    )
  } else {
    cursor = cubicPoint(
      importBtnPos,
      { x: 318, y: 440 },
      { x: 312, y: 555 },
      toastViewPos,
      easeInOutCubic(remap(time, tSuccess + 0.45, tSuccess + 1.9))
    )
  }

  let clickPulse = 0
  if (time >= tClickInput && time < tClickInput + 0.35) {
    clickPulse = remap(time, tClickInput, tClickInput + 0.35)
  } else if (time >= tClickImport && time < tClickImport + 0.38) {
    clickPulse = remap(time, tClickImport, tClickImport + 0.38)
  }

  drawDesktopCursor(ctx, cursor.x, cursor.y, palette, { clickPulse })

  endCameraStage(ctx, camera, palette, toastFocusDim)
}
