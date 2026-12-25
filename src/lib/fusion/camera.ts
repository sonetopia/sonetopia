/**
 * The camera of the fusion theme. Every scene is a flat plane, seen in perspective. Lengths on the
 * plane are in the units its scene is drawn in.
 */

export type Size = { width: number; height: number }
export type Rect = { x: number; y: number; w: number; h: number }

export type Pose = {
  /** The point of the plane it looks at. */
  x: number
  y: number
  /** Units of the plane that fit across the picture. */
  span: number
  /** Radians. */
  yaw: number
  pitch: number
  roll: number
}

/** Row by row; takes a point `[x, y, 1]` to `[x·w, y·w, w]`. */
export type Matrix = readonly number[]

export const clamp = (value: number, from = 0, to = 1) => Math.min(to, Math.max(from, value))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (t: number) => {
  const x = clamp(t)
  return x * x * x * (x * (x * 6 - 15) + 10)
}
/** Off quickly and settling slowly. */
export const settle = (t: number) => 1 - (1 - clamp(t)) ** 3
/** How far `value` is on its way between two others, 0..1. */
export const between = (from: number, to: number, value: number) =>
  to <= from ? (value < to ? 0 : 1) : clamp((value - from) / (to - from))

/**
 * Halfway poses. While the camera comes closer or backs off, one point of the picture stays where
 * it is, as with a zoom lens; sliding there in a straight line would fly past the target first.
 */
export function blend(a: Pose, b: Pose, t: number): Pose {
  if (t <= 0) return a
  if (t >= 1) return b
  const ratio = b.span / a.span
  const way = Math.abs(Math.log(ratio)) < 0.02 ? t : (ratio ** t - 1) / (ratio - 1)
  return {
    x: mix(a.x, b.x, way),
    y: mix(a.y, b.y, way),
    span: a.span * ratio ** t,
    yaw: mix(a.yaw, b.yaw, t),
    pitch: mix(a.pitch, b.pitch, t),
    roll: mix(a.roll, b.roll, t),
  }
}

/** The part of the plane in the picture when the camera is not tilted. */
export function viewOf(pose: Pose, size: Size, centreY = 0.5): Rect {
  const h = (pose.span * size.height) / size.width
  return { x: pose.x - pose.span / 2, y: pose.y - h * centreY, w: pose.span, h }
}

/** Where every point of the plane lands in the picture, both counted from 0 to 1. */
export function lookThrough(pose: Pose, size: Size, centreY = 0.5): Matrix {
  const { yaw, pitch, roll, span } = pose
  const [cy, sy, cp, sp, cr, sr] = [
    Math.cos(yaw),
    Math.sin(yaw),
    Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(roll),
    Math.sin(roll),
  ]
  const scale = size.width / span
  // the plane's right and down directions, turned by yaw, then pitch, then roll
  const right = [cy * cr - sy * sp * sr, cy * sr + sy * sp * cr, -sy * cp].map((part) => part * scale)
  const down = [-cp * sr, cp * cr, sp].map((part) => part * scale)
  const distance = Math.max(size.width, size.height * 0.8) * 1.05
  const at = (axis: number) => -right[axis] * pose.x - down[axis] * pose.y
  const w = [right[2], down[2], at(2) + distance]
  const row = (axis: number, centre: number, length: number) =>
    [right[axis], down[axis], at(axis)].map((part, index) => (part * distance) / length + centre * w[index])
  return [...row(0, 0.5, size.width), ...row(1, centreY, size.height), ...w]
}

export const multiply = (a: Matrix, b: Matrix): Matrix =>
  Array.from({ length: 9 }, (_, index) => {
    const row = Math.floor(index / 3) * 3
    const column = index % 3
    return a[row] * b[column] + a[row + 1] * b[column + 3] + a[row + 2] * b[column + 6]
  })

export function invert([a, b, c, d, e, f, g, h, i]: Matrix): Matrix {
  const determinant = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
  return [
    e * i - f * h,
    c * h - b * i,
    b * f - c * e,
    f * g - d * i,
    a * i - c * g,
    c * d - a * f,
    d * h - e * g,
    b * g - a * h,
    a * e - b * d,
  ].map((part) => part / determinant)
}

export function project(m: Matrix, x: number, y: number): [number, number] {
  const w = m[6] * x + m[7] * y + m[8]
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w]
}

/** The smallest upright part of the plane that has everything in the picture for all of these. */
export function regionOf(planeFromPicture: Matrix[]): Rect {
  const corners = planeFromPicture.flatMap((matrix) =>
    [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ].map(([x, y]) => project(matrix, x, y))
  )
  const xs = corners.map(([x]) => x)
  const ys = corners.map(([, y]) => y)
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

/** The part of a neighbouring scene that is shown in a picture of it: all of `view`, and some more. */
export function cropFor(box: Rect, view: Rect, margin = 1.2): Rect {
  const w = Math.max(view.w, (view.h * box.w) / box.h) * margin
  const h = (w * box.h) / box.w
  return { x: view.x + view.w / 2 - w / 2, y: view.y + view.h / 2 - h / 2, w, h }
}

/** The same pose, on the plane that has the first one's `crop` in its `box`. */
export function carry(pose: Pose, crop: Rect, box: Rect): Pose {
  const scale = box.w / crop.w
  return {
    ...pose,
    x: box.x + (pose.x - crop.x) * scale,
    y: box.y + (pose.y - crop.y) * scale,
    span: pose.span * scale,
  }
}
