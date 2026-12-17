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
  lerp,
  remap,
  smoothCamera,
  type CameraState,
  type Point,
  type PromoPalette,
  type PromoThemeMode,
} from "@/lib/promo-studio/palette"
import {
  beginCameraStage,
  drawAppHeader,
  drawDesktopCursor,
  drawFileDragGhost,
  drawIcon,
  drawOutlineBox,
  drawPageHeader,
  drawPrimaryButton,
  drawSonetopiaToast,
  ellipsizeText,
  endCameraStage,
  MAX_TOAST_ZOOM,
  TOAST_WIDTH,
  type PromoAssets,
} from "@/lib/promo-studio/ui-primitives"

export type UploadSceneConfig = {
  theme: PromoThemeMode
  audioFileName: string
  audioSizeLabel: string
  trackTitle: string
  artist: string
  kindLabel: string
  lyricsFileName: string
  lyricsMetaLabel: string
  lyricsPreviewLine: string
  /** POV zoom level while camera follows the dragged ghost files. */
  followZoom: number
  totalDuration: number
}

export const DEFAULT_UPLOAD_CONFIG: UploadSceneConfig = {
  theme: "dark",
  audioFileName: "Jane Voicemail.mp3",
  audioSizeLabel: "0.1 MB",
  trackTitle: "Jane Voicemail",
  artist: "Jane",
  kindLabel: "Other",
  lyricsFileName: "Jane Voicemail.lrc",
  lyricsMetaLabel: "187 B · Synced Lyrics (.lrc)",
  lyricsPreviewLine: "[00:00.00] Hey, if you're trying to sell me…",
  followZoom: 1.2,
  totalDuration: 12.2,
}

function drawFormLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  palette: PromoPalette
) {
  ctx.font = `500 11.5px ${PROMO_FONT}`
  ctx.fillStyle = palette.foreground
  ctx.textAlign = "left"
  ctx.textBaseline = "middle"
  ctx.fillText(text, x, y)
}

function drawStaticFieldBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  value: string,
  palette: PromoPalette,
  withChevron = false
) {
  drawOutlineBox(ctx, x, y, w, h, 7, palette)
  ctx.font = `400 12px ${PROMO_FONT}`
  ctx.fillStyle = value ? palette.foreground : palette.mutedFg
  ctx.textAlign = "left"
  ctx.textBaseline = "middle"
  ctx.fillText(ellipsizeText(ctx, value, w - (withChevron ? 30 : 18)), x + 10, y + h / 2 + 0.5)
  if (withChevron) {
    drawIcon(ctx, "chevron-down", x + w - 14, y + h / 2, 13, palette.mutedFg, 1.9)
  }
}

// Timeline choreography beats (seconds)
const tDrag1Start = 0.55
const tDrag1Hover = 1.65
const tDrag1Drop = 3.05
const tScrollStart = 3.35
const tScrollEnd = 4.45
const tDrag2Start = 4.65
const tDrag2Hover = 6.05
const tDrag2Drop = 7.65
const tClickSave = 9.05
const tSaveDone = 9.6
/** Draft card + submit button dissolve over this long once the toast appears. */
const DRAFT_EXIT = 0.4

export const UPLOAD_BEATS = [
  { label: "Drag .mp3", t: 1.9 },
  { label: "Details Open", t: 4.3 },
  { label: "Drag .lrc", t: 6.3 },
  { label: "Saved Toast", t: 10.6 },
]

// Page scroll: smoothly returns up after Save so the dropzone stays visible behind the toast
const baseScroll = 92
const afterDropScroll = 268

// Key layout Y coordinates in document space (converted to viewport via `y - scrollY`)
const pageHeaderDocY = 66
const onlineCardDocY = 112
const onlineCardH = 74 // collapsed glimpse above separator
const sepDocY = onlineCardDocY + onlineCardH + 20
const dropDocY = sepDocY + 18
const dropH = 166
const draftBlockDocY = dropDocY + dropH + 16
// Lyrics field inside draft card
const lyricsBoxDocY = draftBlockDocY + 286

function uploadScrollAt(time: number) {
  const raw =
    time < tScrollStart
      ? baseScroll
      : lerp(baseScroll, afterDropScroll, easeInOutCubic(remap(time, tScrollStart, tScrollEnd)))
  return time < tSaveDone
    ? raw
    : lerp(afterDropScroll, 56, easeInOutCubic(remap(time, tSaveDone + 0.35, tSaveDone + 1.3)))
}

/** Dropzone center while drag #1 happens (page is still at its base scroll). */
const dropCenterVp: Point = { x: VIEW_W / 2, y: dropDocY + dropH / 2 - baseScroll }
const lyricsCenterVp: Point = { x: 175, y: lyricsBoxDocY + 22 - afterDropScroll }

/** Save button center while the draft card is open (before the save completes). */
function saveBtnDraftCenterVp(time: number): Point {
  return { x: 76, y: draftBlockDocY + 388 + 16 - uploadScrollAt(Math.min(time, tSaveDone)) }
}

/** Ghost file #1 (.mp3) pointer path, keeps the full ghost card inside the viewport. */
function drag1PosAt(tau: number): Point {
  const p = easeInOutCubic(remap(tau, tDrag1Start, tDrag1Drop - 0.15))
  return cubicPoint(
    { x: 292, y: 118 },
    { x: 256, y: 148 },
    { x: 222, y: dropCenterVp.y - 30 },
    { x: 184, y: dropCenterVp.y - 12 },
    p
  )
}

/** Ghost file #2 (.lrc) pointer path. */
function drag2PosAt(tau: number): Point {
  const p = easeInOutCubic(remap(tau, tDrag2Start, tDrag2Drop - 0.18))
  return cubicPoint(
    { x: 286, y: 176 },
    { x: 252, y: 235 },
    { x: 220, y: lyricsCenterVp.y - 36 },
    { x: 182, y: lyricsCenterVp.y - 12 },
    p
  )
}

/** Where the camera wants to be at `time` (before spring smoothing). */
function uploadCameraTarget(time: number, config: UploadSceneConfig): CameraState {
  const zFollow = config.followZoom
  const saveVp = saveBtnDraftCenterVp(tClickSave)
  const toastZoom = Math.min(MAX_TOAST_ZOOM, zFollow)

  if (time < tDrag1Drop + 0.25) {
    const ghost = drag1PosAt(Math.max(tDrag1Start, time))
    const enterBlend = easeInOutCubic(remap(time, 0.0, 0.85))
    const settleBlend = easeInOutCubic(remap(time, tDrag1Drop - 0.25, tDrag1Drop + 0.25))
    return {
      cx: lerp(lerp(205, ghost.x + 8, enterBlend), 187.5, settleBlend),
      cy: lerp(lerp(220, ghost.y + 38, enterBlend), dropCenterVp.y + 12, settleBlend),
      zoom: lerp(zFollow - 0.06, zFollow, enterBlend),
    }
  }
  if (time < tDrag2Start) {
    // Follow the page scroll, then drift right toward where the .lrc ghost will appear
    const p = easeInOutCubic(remap(time, tDrag1Drop + 0.25, tDrag2Start))
    const startGhost2 = drag2PosAt(tDrag2Start)
    const dropVp = dropCenterVp.y + baseScroll - uploadScrollAt(time)
    return {
      cx: lerp(187.5, startGhost2.x - 10, p),
      cy: lerp(dropVp + 12, startGhost2.y + 42, p),
      zoom: lerp(zFollow, zFollow - 0.04, Math.sin(p * Math.PI)),
    }
  }
  if (time < tDrag2Drop + 0.35) {
    const ghost = drag2PosAt(time)
    const settle = easeInOutCubic(remap(time, tDrag2Drop - 0.2, tDrag2Drop + 0.35))
    return {
      cx: lerp(ghost.x + 8, 187.5, settle),
      cy: lerp(ghost.y + 42, lyricsCenterVp.y + 6, settle),
      zoom: lerp(zFollow + 0.03, zFollow, settle),
    }
  }
  if (time < tSaveDone) {
    const p = easeInOutCubic(remap(time, tDrag2Drop + 0.35, tClickSave))
    return {
      cx: lerp(187.5, 168, p),
      cy: lerp(lyricsCenterVp.y + 6, saveVp.y - 36, p),
      zoom: lerp(zFollow, zFollow - 0.06, p),
    }
  }
  // Saved: the toast lands first, then the camera eases down to frame it (no simultaneous jerk)
  const settle = easeInOutCubic(remap(time, tSaveDone + 0.2, tSaveDone + 1.4))
  const drift = easeOutCubic(remap(time, tSaveDone + 1.4, config.totalDuration))
  return {
    cx: lerp(168, 187.5, settle),
    cy: lerp(saveVp.y - 36, VIEW_H, settle),
    zoom: lerp(zFollow - 0.06, toastZoom * 0.985, settle) * (1 + 0.015 * drift),
  }
}

export function uploadCameraAt(time: number, config: UploadSceneConfig): CameraState {
  return smoothCamera(
    (t) => uploadCameraTarget(t, config),
    time,
    // Tight while chasing the ghost files, slower for the final toast framing
    (t) => (t >= tSaveDone ? 0.4 : 0.3)
  )
}

export function drawUploadLrcScene(
  ctx: CanvasRenderingContext2D,
  time: number,
  config: UploadSceneConfig,
  assets: PromoAssets
) {
  const palette = PROMO_PALETTES[config.theme]

  const scrollY = uploadScrollAt(time)

  const hasLyrics = time >= tDrag2Drop
  const dropActive1 = time >= tDrag1Hover && time < tDrag1Drop
  const dropActive2 = time >= tDrag2Hover && time < tDrag2Drop
  const isSaving = time >= tClickSave && time < tSaveDone
  const isSaved = time >= tSaveDone

  // Draft card + button stay (fading out) for a beat after the toast appears
  const draftExit = easeInOutCubic(remap(time, tSaveDone, tSaveDone + DRAFT_EXIT))
  const draftVisible = time >= tDrag1Drop && time < tSaveDone + DRAFT_EXIT
  // The mouse never teleports: it stays at the Save button's on-screen spot, not the doc position
  const saveBtnCenterVp: Point = saveBtnDraftCenterVp(tClickSave)

  // Evaluate cursor position across the whole scene
  let cursor: Point
  let cursorOpacity = 1
  let draggingCopy = false

  if (time < tDrag1Start) {
    cursor = drag1PosAt(tDrag1Start)
    cursorOpacity = remap(time, 0.25, tDrag1Start)
  } else if (time < tDrag1Drop + 0.22) {
    cursor = drag1PosAt(Math.min(time, tDrag1Drop))
    draggingCopy = time < tDrag1Drop
  } else if (time < tDrag2Start) {
    // Cursor drifts naturally off to the right to grab the .lrc file!
    const p = easeInOutCubic(remap(time, tDrag1Drop + 0.22, tDrag2Start))
    cursor = cubicPoint(
      drag1PosAt(tDrag1Drop),
      { x: 255, y: 215 },
      { x: 330, y: 195 },
      drag2PosAt(tDrag2Start),
      p
    )
  } else if (time < tDrag2Drop + 0.22) {
    cursor = drag2PosAt(Math.min(time, tDrag2Drop))
    draggingCopy = time < tDrag2Drop
  } else if (time < tSaveDone + 0.3) {
    const p = easeInOutCubic(remap(time, tDrag2Drop + 0.22, tClickSave - 0.12))
    cursor = cubicPoint(
      drag2PosAt(tDrag2Drop),
      { x: 145, y: lyricsCenterVp.y + 42 },
      { x: 96, y: saveBtnCenterVp.y - 18 },
      saveBtnCenterVp,
      p
    )
  } else {
    const toastViewBtn = { x: (VIEW_W + TOAST_WIDTH) / 2 - 19 - 14 - 22, y: VIEW_H - 24 - 30 }
    const p = easeInOutCubic(remap(time, tSaveDone + 0.3, tSaveDone + 1.5))
    cursor = cubicPoint(
      saveBtnCenterVp,
      { x: 165, y: 515 },
      { x: 255, y: 575 },
      toastViewBtn,
      p
    )
  }

  // Cinematic POV camera: follows the ghost files through a damped spring (no hard stops)
  const camera = uploadCameraAt(time, config)

  beginCameraStage(ctx, camera, palette)

  // --- Scrollable page content ---
  ctx.save()
  ctx.translate(0, -scrollY)

  drawPageHeader(ctx, pageHeaderDocY, palette)

  // Glimpsed OnlineImport card above separator
  ctx.fillStyle = palette.card
  ctx.strokeStyle = palette.border
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(16, onlineCardDocY, VIEW_W - 32, onlineCardH, 12)
  ctx.fill()
  ctx.stroke()
  ctx.font = `500 13px ${PROMO_FONT}`
  ctx.fillStyle = palette.foreground
  ctx.textAlign = "left"
  ctx.textBaseline = "middle"
  ctx.fillText("Search or paste a link", 30, onlineCardDocY + 24)
  drawOutlineBox(ctx, 30, onlineCardDocY + 38, VIEW_W - 60, 26, 7, palette)

  // Separator: "or upload from your device"
  ctx.fillStyle = palette.border
  ctx.fillRect(16, sepDocY, 92, 1)
  ctx.fillRect(VIEW_W - 16 - 92, sepDocY, 92, 1)
  ctx.font = `400 11.5px ${PROMO_FONT}`
  ctx.fillStyle = palette.mutedFg
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillText("or upload from your device", VIEW_W / 2, sepDocY)

  // Dashed Audio Dropzone (exact UploadForm.tsx lines 267-304!)
  const dropX = 16
  const dropW = VIEW_W - 32
  const dropPulse =
    time >= tDrag1Drop && time < tDrag1Drop + 0.35
      ? Math.sin(remap(time, tDrag1Drop, tDrag1Drop + 0.35) * Math.PI)
      : 0

  ctx.save()
  if (dropActive1 || dropPulse > 0) {
    ctx.shadowColor = palette.primaryGlow
    ctx.shadowBlur = 32
  }
  ctx.fillStyle = dropActive1
    ? palette.primarySoft
    : palette.mode === "dark"
      ? "rgba(36, 28, 23, 0.65)"
      : "rgba(255, 255, 255, 0.75)"
  ctx.strokeStyle = dropActive1 || dropPulse > 0 ? palette.primary : palette.borderStrong
  ctx.lineWidth = dropActive1 ? 1.6 : 1.1
  ctx.setLineDash([5, 4])
  ctx.beginPath()
  ctx.roundRect(dropX, dropDocY, dropW, dropH, 12)
  ctx.fill()
  ctx.stroke()
  ctx.setLineDash([])
  ctx.restore()

  // Upload circle icon
  const iconCy = dropDocY + 36
  ctx.fillStyle = dropActive1 ? palette.primary : palette.accent
  ctx.beginPath()
  ctx.arc(VIEW_W / 2, iconCy, 21, 0, Math.PI * 2)
  ctx.fill()
  drawIcon(
    ctx,
    "hard-drive-upload",
    VIEW_W / 2,
    iconCy,
    19,
    dropActive1 ? palette.primaryFg : palette.accentFg,
    2
  )

  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.font = `500 13.5px ${PROMO_FONT}`
  ctx.fillStyle = dropActive1 ? palette.primary : palette.foreground
  ctx.fillText(
    dropActive1 ? "Release to upload" : "Select your audio to upload",
    VIEW_W / 2,
    dropDocY + 76
  )

  ctx.font = `400 11.5px ${PROMO_FONT}`
  ctx.fillStyle = palette.mutedFg
  ctx.fillText(
    dropActive1 ? "Drop the files to add them to the list below." : "Or drop your files here.",
    VIEW_W / 2,
    dropDocY + 100
  )

  // "Choose files" outline button inside dropzone
  const cfW = 108
  const cfH = 30
  const cfX = (VIEW_W - cfW) / 2
  const cfY = dropDocY + 120
  drawOutlineBox(ctx, cfX, cfY, cfW, cfH, 8, palette)
  drawIcon(ctx, "upload", cfX + 18, cfY + cfH / 2, 13.5, palette.foreground, 1.9)
  ctx.font = `500 12.5px ${PROMO_FONT}`
  ctx.fillStyle = palette.foreground
  ctx.textAlign = "left"
  ctx.fillText("Choose files", cfX + 31, cfY + cfH / 2 + 0.5)

  // --- Draft Card (`1 file ready to save`) after Drag #1 drops ---
  if (draftVisible) {
    const enterDraft = easeOutCubic(remap(time, tDrag1Drop, tDrag1Drop + 0.32))
    ctx.save()
    ctx.globalAlpha = enterDraft * (1 - draftExit)
    ctx.translate(0, (1 - enterDraft) * 10)

    // Header bar: "1 file ready to save" | "× Clear all"
    ctx.font = `500 13px ${PROMO_FONT}`
    ctx.fillStyle = palette.foreground
    ctx.textAlign = "left"
    ctx.textBaseline = "middle"
    ctx.fillText("1 file ready to save", 16, draftBlockDocY + 11)

    ctx.font = `500 11.5px ${PROMO_FONT}`
    ctx.fillStyle = palette.mutedFg
    ctx.textAlign = "right"
    ctx.fillText("×  Clear all", VIEW_W - 18, draftBlockDocY + 11)

    // Draft card box
    const cardX = 16
    const cardY = draftBlockDocY + 28
    const cardW = VIEW_W - 32
    const cardH = 344

    ctx.fillStyle = palette.card
    ctx.strokeStyle = palette.border
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.roundRect(cardX, cardY, cardW, cardH, 12)
    ctx.fill()
    ctx.stroke()

    // Top summary row inside draft card
    ctx.fillStyle = palette.muted
    ctx.beginPath()
    ctx.roundRect(cardX + 11, cardY + 11, 34, 34, 8)
    ctx.fill()
    drawIcon(ctx, "file-audio", cardX + 28, cardY + 28, 15, palette.mutedFg, 1.9)

    ctx.textAlign = "left"
    ctx.font = `500 13px ${PROMO_FONT}`
    ctx.fillStyle = palette.foreground
    ctx.fillText(ellipsizeText(ctx, config.trackTitle, 175), cardX + 54, cardY + 21)

    ctx.font = `400 10.8px ${PROMO_FONT}`
    ctx.fillStyle = palette.mutedFg
    ctx.fillText(
      ellipsizeText(ctx, `${config.audioFileName} - ${config.audioSizeLabel}`, 185),
      cardX + 54,
      cardY + 36
    )

    // Details chevron + trash icon
    ctx.font = `500 11.5px ${PROMO_FONT}`
    ctx.fillStyle = palette.mutedFg
    ctx.fillText("Details", cardX + cardW - 72, cardY + 28)
    drawIcon(ctx, "trash", cardX + cardW - 19, cardY + 28, 13.5, palette.mutedFg, 1.8)

    // Expanded details panel divider & subtle tint
    const detY = cardY + 56
    ctx.fillStyle = palette.mode === "dark" ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.015)"
    ctx.fillRect(cardX + 1, detY, cardW - 2, cardH - 57)
    ctx.fillStyle = palette.border
    ctx.fillRect(cardX, detY, cardW, 1)

    const fx = cardX + 12
    const fw = cardW - 24

    // Title field
    drawFormLabel(ctx, "Title", fx, detY + 16, palette)
    drawStaticFieldBox(ctx, fx, detY + 26, fw, 29, config.trackTitle, palette)

    // 2-column Artist + Audio type row (compact mobile grid so Lyrics file sits prominently!)
    const colW = (fw - 10) / 2
    drawFormLabel(ctx, "Artist / creator", fx, detY + 70, palette)
    drawStaticFieldBox(ctx, fx, detY + 80, colW, 29, config.artist, palette)

    drawFormLabel(ctx, "Audio type", fx + colW + 10, detY + 70, palette)
    drawStaticFieldBox(ctx, fx + colW + 10, detY + 80, colW, 29, config.kindLabel, palette, true)

    // Cover image row
    drawFormLabel(ctx, "Cover image", fx, detY + 124, palette)
    drawOutlineBox(ctx, fx, detY + 134, 108, 28, 7, palette)
    drawIcon(ctx, "image-plus", fx + 16, detY + 148, 13, palette.foreground, 1.9)
    ctx.font = `500 11.5px ${PROMO_FONT}`
    ctx.fillStyle = palette.foreground
    ctx.textAlign = "left"
    ctx.fillText("Choose cover", fx + 27, detY + 148.5)
    ctx.font = `400 11px ${PROMO_FONT}`
    ctx.fillStyle = palette.mutedFg
    ctx.fillText("No cover", fx + 116, detY + 148.5)

    // --- LYRICS FILE (OPTIONAL) — Highlighted Drop Target & Attached State! ---
    const lrcLabelY = detY + 178
    drawFormLabel(ctx, "Lyrics file (optional)", fx, lrcLabelY, palette)

    const lrcDropPulse =
      time >= tDrag2Drop && time < tDrag2Drop + 0.4
        ? Math.sin(remap(time, tDrag2Drop, tDrag2Drop + 0.4) * Math.PI)
        : 0

    // Interactive dropzone highlight container around Lyrics file row
    const lrcBoxX = fx - 5
    const lrcBoxY = lrcLabelY + 10
    const lrcBoxW = fw + 10
    const lrcBoxH = 40
    if (dropActive2 || lrcDropPulse > 0 || hasLyrics) {
      ctx.save()
      if (dropActive2 || lrcDropPulse > 0) {
        ctx.shadowColor = palette.primaryGlow
        ctx.shadowBlur = 22
      }
      ctx.fillStyle = dropActive2
        ? palette.primarySoft
        : hasLyrics
          ? palette.mode === "dark"
            ? "rgba(244, 151, 82, 0.07)"
            : "rgba(212, 100, 32, 0.06)"
          : "transparent"
      ctx.strokeStyle =
        dropActive2 || lrcDropPulse > 0 ? palette.primary : palette.primaryRing
      ctx.lineWidth = dropActive2 ? 1.5 : 1
      if (dropActive2) ctx.setLineDash([4, 3])
      ctx.beginPath()
      ctx.roundRect(lrcBoxX, lrcBoxY, lrcBoxW, lrcBoxH, 9)
      ctx.fill()
      ctx.stroke()
      ctx.setLineDash([])
      ctx.restore()
    }

    const btnLrcW = hasLyrics ? 108 : 124
    const btnLrcY = lrcBoxY + 6
    drawOutlineBox(ctx, fx, btnLrcY, btnLrcW, 28, 7, palette, dropActive2)
    drawIcon(
      ctx,
      "file-text",
      fx + 15,
      btnLrcY + 14,
      13.5,
      hasLyrics || dropActive2 ? palette.primary : palette.foreground,
      1.9
    )
    ctx.font = `500 11.5px ${PROMO_FONT}`
    ctx.fillStyle = dropActive2 ? palette.primary : palette.foreground
    ctx.textAlign = "left"
    ctx.fillText(
      hasLyrics ? "Change lyrics" : "Choose .lrc / .txt",
      fx + 26,
      btnLrcY + 14.5
    )

    // Right status text: "Found automatically on LRCLIB" -> "Release to attach .lrc" -> "Jane - Jane Voicemail.lrc"
    const statusX = fx + btnLrcW + 9
    const statusMaxW = fw - btnLrcW - (hasLyrics ? 28 : 10)
    ctx.font = hasLyrics || dropActive2 ? `500 11.5px ${PROMO_FONT}` : `400 11px ${PROMO_FONT}`
    ctx.fillStyle = dropActive2
      ? palette.primary
      : hasLyrics
        ? palette.foreground
        : palette.mutedFg
    ctx.fillText(
      ellipsizeText(
        ctx,
        dropActive2
          ? "Release to attach .lrc"
          : hasLyrics
            ? config.lyricsFileName
            : "Found automatically on LRCLIB",
        statusMaxW
      ),
      statusX,
      btnLrcY + 14.5
    )

    if (hasLyrics) {
      drawIcon(ctx, "x", fx + fw - 8, btnLrcY + 14, 12.5, palette.mutedFg, 1.9)
    }

    // "How do I make synced lyrics?" collapsible help pill
    const helpY = lrcBoxY + lrcBoxH + 8
    ctx.fillStyle = palette.mode === "dark" ? "rgba(51, 41, 34, 0.4)" : "rgba(248, 242, 235, 0.7)"
    ctx.strokeStyle = palette.border
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.roundRect(fx, helpY, fw, 28, 7)
    ctx.fill()
    ctx.stroke()
    ctx.font = `500 11px ${PROMO_FONT}`
    ctx.fillStyle = palette.foreground
    ctx.fillText("How do I make synced lyrics?", fx + 10, helpY + 14.5)
    drawIcon(ctx, "chevron-down", fx + fw - 14, helpY + 14, 12.5, palette.mutedFg, 1.9)

    ctx.restore()
  }

  // Primary "Save 1 file" / "Save to library" submit button
  const saveHover = time >= tClickSave - 0.35 && time < tClickSave
  const savePress = time >= tClickSave && time < tClickSave + 0.12
  const stillDraft = draftVisible
  const uploading = isSaving || (stillDraft && isSaved)
  const saveLabel = uploading ? "Uploading..." : "Save to library"
  const saveW = uploading ? 116 : 128
  const btnAlpha = stillDraft
    ? 1 - draftExit
    : time < tDrag1Drop
      ? 1
      : easeOutCubic(remap(time, tSaveDone + DRAFT_EXIT, tSaveDone + DRAFT_EXIT + 0.35))
  ctx.save()
  ctx.globalAlpha = btnAlpha
  drawPrimaryButton(
    ctx,
    16,
    stillDraft ? draftBlockDocY + 388 : dropDocY + dropH + 18,
    stillDraft && !uploading ? 112 : saveW,
    33,
    stillDraft && !uploading ? "Save 1 file" : saveLabel,
    uploading ? "loader" : "upload",
    palette,
    {
      disabled: !stillDraft,
      hovered: saveHover,
      pressed: savePress,
      spinning: uploading,
      spinAngle: time * 8.5,
    }
  )
  ctx.restore()

  ctx.restore() // end scrollY

  // Subtle background dim when focusing on final success toast
  const finalDim = easeInOutCubic(remap(time, tSaveDone + 0.25, tSaveDone + 1.0))
  if (finalDim > 0.01) {
    ctx.save()
    ctx.fillStyle = `rgba(10, 7, 5, ${(finalDim * 0.34).toFixed(3)})`
    ctx.fillRect(0, 52, VIEW_W, VIEW_H - 52)
    ctx.restore()
  }

  // Sticky top AppShell header
  drawAppHeader(ctx, palette, assets)

  // --- Floating PC Dragged File Ghosts (rendered above UI, right beneath desktop cursor!) ---
  // Ghost #1: Audio MP3 file
  if (time >= tDrag1Start - 0.1 && time <= tDrag1Drop + 0.22) {
    const enter = easeOutCubic(remap(time, tDrag1Start - 0.1, tDrag1Start + 0.25))
    const dropOut = 1 - easeInOutCubic(remap(time, tDrag1Drop, tDrag1Drop + 0.22))
    const prev = drag1PosAt(Math.max(tDrag1Start, time - 0.05))
    const vx = (cursor.x - prev.x) * 20
    const vy = (cursor.y - prev.y) * 20
    const tilt = Math.max(-0.085, Math.min(0.06, vx * 0.00055 - 0.025))
    drawFileDragGhost(ctx, cursor.x, cursor.y, palette, {
      fileName: config.audioFileName,
      metaText: `${config.audioSizeLabel} · MP3 Audio`,
      extBadge: "MP3",
      tilt,
      opacity: enter * dropOut,
      scale: (0.94 + 0.06 * enter) * (0.72 + 0.28 * dropOut),
      trailOffset: {
        dx: Math.max(-12, Math.min(12, -vx * 0.035)),
        dy: Math.max(-10, Math.min(10, -vy * 0.035)),
      },
    })
  }

  // Ghost #2: Synced Lyrics .lrc file
  if (time >= tDrag2Start - 0.1 && time <= tDrag2Drop + 0.22) {
    const enter = easeOutCubic(remap(time, tDrag2Start - 0.1, tDrag2Start + 0.25))
    const dropOut = 1 - easeInOutCubic(remap(time, tDrag2Drop, tDrag2Drop + 0.22))
    const prev = drag2PosAt(Math.max(tDrag2Start, time - 0.05))
    const vx = (cursor.x - prev.x) * 20
    const vy = (cursor.y - prev.y) * 20
    const tilt = Math.max(-0.085, Math.min(0.06, vx * 0.00055 - 0.022))
    drawFileDragGhost(ctx, cursor.x, cursor.y, palette, {
      fileName: config.lyricsFileName,
      metaText: config.lyricsMetaLabel,
      extBadge: "LRC",
      snippetText: config.lyricsPreviewLine,
      tilt,
      opacity: enter * dropOut,
      scale: (0.94 + 0.06 * enter) * (0.72 + 0.28 * dropOut),
      trailOffset: {
        dx: Math.max(-12, Math.min(12, -vx * 0.035)),
        dy: Math.max(-10, Math.min(10, -vy * 0.035)),
      },
    })
  }

  // Final Success Toast (`1 file added to your library.`)
  if (isSaved) {
    const enter = clamp01(easeOutBack(remap(time, tSaveDone, tSaveDone + 0.42), 1.06))
    drawSonetopiaToast(ctx, palette, {
      progress: enter,
      kind: "success",
      title: "1 file added to your library.",
      description: `${config.trackTitle} · synced .lrc attached`,
      actionLabel: "View",
      actionHovered: time >= tSaveDone + 1.4,
      successPop: remap(time, tSaveDone, tSaveDone + 0.45),
    })
  }

  // Click ripple on drop or Save button click
  let clickPulse = 0
  if (time >= tClickSave && time < tClickSave + 0.36) {
    clickPulse = remap(time, tClickSave, tClickSave + 0.36)
  }

  drawDesktopCursor(ctx, cursor.x, cursor.y, palette, {
    opacity: cursorOpacity,
    draggingCopy,
    clickPulse,
  })

  endCameraStage(ctx, camera, palette, finalDim)
}
