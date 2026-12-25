import type { Brush, Measure } from "@/lib/fusion/brush"
import {
  blend,
  carry,
  clamp,
  cropFor,
  invert,
  lookThrough,
  mix,
  project,
  regionOf,
  settle,
  smooth,
  type Pose,
  type Rect,
  type Size,
} from "@/lib/fusion/camera"
import { actAt, type Cut, type Film } from "@/lib/fusion/film"
import { pick, randomFrom } from "@/lib/fusion/random"
import { SCENES } from "@/lib/fusion/scenes"
import type { SceneSet, Song } from "@/lib/fusion/scenes/scene"

/** Puts the scenes of a film next to and inside each other, and moves the camera through them. */

type Tilt = { yaw: number; pitch: number; roll: number }
/** One place the camera goes to within a scene. */
type Shot = {
  at: number
  /** Seconds it takes to get there. */
  takes: number
  focus: Rect
  /** The scene it is a shot of. */
  set: SceneSet
  /** How much more than the focus is in the picture, first and once it has settled. */
  wide: number
  close: number
  tilt: Tilt
}

/** Degrees. None is steep enough to make the words hard to read. */
const TILTS: readonly Tilt[] = [
  { yaw: -17, pitch: 9, roll: -3 },
  { yaw: 15, pitch: 11, roll: 2.5 },
  { yaw: -10, pitch: -10, roll: 3 },
  { yaw: 18, pitch: -5, roll: -2.5 },
  { yaw: -14, pitch: -7, roll: -3.5 },
  { yaw: 9, pitch: 14, roll: 3.5 },
]
const RADIANS = Math.PI / 180
/** Seconds without words after which the camera starts to look around, and how long it stays. */
const REST_DELAY = 1.3
const REST_SECONDS = 5.5
/** What there is to read stays this far from the edges, as a part of the picture. */
const EDGE = 0.035
/** How long before a cut the next scene is made. */
const READY_SECONDS = 1.2
/** A picture in a picture in a picture is too small to see anything in. */
const DEEPEST = 2
/** How much more of a neighbour is in its picture than the camera sees of it. */
const PICTURE_MARGIN = 1.08
/** How far apart two scenes are that the camera swings between, in lengths of the picture. */
const WHIP_LENGTHS = 1.3

/** A hand holding the camera: slow, small, and never quite repeating. */
const sway = (time: number, seed: number) =>
  Math.sin(time * 0.61 + seed) * 0.6 + Math.sin(time * 1.07 + seed * 2.3) * 0.4

export type View = Size & {
  /** Where the camera's target is in the picture; lower than 0.5 leaves room at the bottom. */
  centreY: number
  /** For people who asked for less motion: no tilt, and plain cuts. */
  calm: boolean
}

/** Where another scene is on the plane of a scene: its `crop` is what is in `box`. */
type Place = { crop: Rect; box: Rect }

export class Stage {
  private readonly sets = new Map<number, SceneSet>()
  private readonly shots = new Map<number, Shot[]>()
  private readonly crops = new Map<number, Rect>()
  private readonly besides = new Map<number, Place>()
  private readonly film: Film
  private readonly song: Song
  private readonly view: View
  private readonly measure: Measure

  constructor(film: Film, song: Song, view: View, measure: Measure) {
    this.film = film
    this.song = song
    this.view = view
    this.measure = measure
  }

  /** Where the camera is, and on the plane of which act. `since` is when it got onto that plane. */
  cameraAt(time: number): { act: number; pose: Pose; since: number; isCutting: boolean } {
    const index = actAt(this.film, time)
    const { cut } = this.film.acts[index]
    if (!cut || time >= cut.to) return { act: index, pose: this.poseIn(index, time), since: cut?.to ?? -Infinity, isCutting: false }
    if (this.view.calm) {
      const middle = (cut.from + cut.to) / 2
      const act = time < middle ? index - 1 : index
      return { act, pose: this.poseIn(act, time), since: act === index ? middle : -Infinity, isCutting: false }
    }
    const before = this.poseIn(index - 1, time)
    const after = this.poseIn(index, time)
    // it sets off quickly and arrives gently
    const there = smooth(1 - (1 - (time - cut.from) / (cut.to - cut.from)) ** 1.35)
    if (cut.kind === "whip") {
      const { crop, box } = this.besideOf(index)
      const pose = blend(before, carry(after, crop, box), there)
      // it leans into the turn
      const lean = Math.sin(there * Math.PI) * (cut.direction[0] || cut.direction[1] * 0.5) * 0.09
      return {
        act: index - 1,
        pose: { ...pose, span: pose.span * (1 + Math.abs(lean)), roll: pose.roll + lean },
        since: cut.from,
        isCutting: true,
      }
    }
    const host = cut.kind === "outof" ? index : index - 1
    const picture = this.setOf(host).picture
    if (!picture) return { act: index, pose: after, since: cut.from, isCutting: true }
    const crop = this.cropOf(index)
    const pose =
      cut.kind === "outof"
        ? blend(carry(before, crop, picture), after, there)
        : blend(before, carry(after, crop, picture), there)
    return { act: host, pose, since: cut.from, isCutting: true }
  }

  paint(brush: Brush, act: number, time: number) {
    this.paintAct(brush, act, time, 0)
    const next = this.film.acts[act + 1]
    // put in its place ahead of time, so that the cut to it does not have to wait
    if (next && time > this.film.acts[act].leaves - READY_SECONDS) this.shotsOf(act + 1)
    if (next?.cut?.kind !== "whip" || time < next.cut.from || this.view.calm) return
    const { crop, box } = this.besideOf(act + 1)
    brush.window(box, crop, 0, (inside) => this.paintAct(inside, act + 1, time, 0))
  }

  private paintAct(brush: Brush, act: number, time: number, depth: number) {
    const { acts } = this.film
    const { picture } = acts[act]
    this.setOf(act).paint(brush, time, (box, radius) => {
      const neighbour = picture === "last" ? act - 1 : act + 1
      if (!acts[neighbour] || depth >= DEEPEST) {
        brush.box(box.x, box.y, box.w, box.h, "#8a8f98", radius)
        return
      }
      const whole = this.cropOf(picture === "last" ? act : neighbour)
      const h = (whole.w * box.h) / box.w
      const crop = { ...whole, y: whole.y + (whole.h - h) / 2, h }
      // what has been left behind stands still
      const then = picture === "last" ? Math.min(time, acts[act].cut?.to ?? time) : time
      brush.window(box, crop, radius, (inside) => this.paintAct(inside, neighbour, then, depth + 1))
    })
  }

  private setOf(index: number): SceneSet {
    let set = this.sets.get(index)
    if (!set) {
      const act = this.film.acts[index]
      set = SCENES[act.scene](act, this.song, this.measure)
      this.sets.set(index, set)
    }
    return set
  }

  /** The part of a scene that is in the picture it comes out of, or leaves the last scene in. */
  private cropOf(index: number): Rect {
    let crop = this.crops.get(index)
    if (!crop) {
      const { cut } = this.film.acts[index]
      const isInto = cut?.kind === "into"
      const pose = isInto ? this.poseIn(index, cut.to) : this.poseIn(index - 1, cut?.from ?? 0)
      const box = this.setOf(isInto ? index - 1 : index).picture ?? { x: 0, y: 0, w: 1, h: 1 }
      const { centreY } = this.view
      crop = cropFor(box, regionOf([invert(lookThrough(pose, this.view, centreY))]), PICTURE_MARGIN)
      this.crops.set(index, crop)
    }
    return crop
  }

  /** Where a scene is that the camera swings to: next to the last one, beyond the edge between them. */
  private besideOf(index: number): Place {
    let place = this.besides.get(index)
    if (!place) {
      const cut = this.film.acts[index].cut as Cut
      const [dx, dy] = cut.direction
      const from = this.poseIn(index - 1, cut.from)
      const to = this.poseIn(index, cut.to)
      const length = from.span * (dx === 0 ? this.view.height / this.view.width : 1) * WHIP_LENGTHS
      const [x, y] = [from.x + dx * length, from.y + dy * length]
      // far more than the camera gets to see on every side but the one with the edge
      const far = from.span * 12
      const box = {
        x: x + (dx > 0 ? -length / 2 : -far),
        y: y + (dy > 0 ? -length / 2 : -far),
        w: dx === 0 ? far * 2 : far + length / 2,
        h: dy === 0 ? far * 2 : far + length / 2,
      }
      const scale = to.span / from.span
      place = {
        box,
        crop: { x: to.x + (box.x - x) * scale, y: to.y + (box.y - y) * scale, w: box.w * scale, h: box.h * scale },
      }
      this.besides.set(index, place)
    }
    return place
  }

  private shotsOf(index: number): Shot[] {
    const known = this.shots.get(index)
    if (known) return known
    const act = this.film.acts[index]
    const set = this.setOf(index)
    const random = randomFrom(act.seed ^ 0x5bd1e995)
    let last: Tilt | null = null
    const nextTilt = (strength: number) => {
      const before: Tilt | null = last
      last = pick(random, TILTS.filter((tilt) => !before || tilt.yaw * before.yaw < 0))
      const { yaw, pitch, roll } = last
      return { yaw: yaw * strength, pitch: pitch * strength, roll: roll * strength }
    }
    const shots = act.lines.map((line, row): Shot => {
      const before = act.lines[row - 1]
      const lead = before ? clamp((line.at - before.typedTo) * 0.6, 0.14, 0.45) : 0
      const tail = clamp((line.until - line.at) * 0.2, 0.24, 0.5)
      return {
        at: before ? line.at - lead : -Infinity,
        takes: lead + tail,
        focus: set.lines[row],
        set,
        // the first look at an app is a wider one, to see which one it is
        wide: before ? 1.08 : this.film.shape === "tall" ? 1.14 : 1.28,
        close: 1,
        tilt: nextTilt(clamp((line.until - line.at) / 3, 0.55, 1)),
      }
    })
    // while nothing is sung it looks at the whole app, and back at the last words
    const written = act.lines[act.lines.length - 1].typedTo
    const focuses = [set.frame, set.lines[set.lines.length - 1]]
    const until = Math.min(act.leaves, Math.max(this.film.duration, written))
    for (let turn = 0; written + REST_DELAY + turn * REST_SECONDS < until - 2.4; turn += 1) {
      const isFrame = turn % 2 === 0
      shots.push({
        at: written + REST_DELAY + turn * REST_SECONDS,
        takes: 2.3,
        focus: focuses[turn % 2],
        set,
        wide: isFrame ? 1.02 : 1.2,
        close: isFrame ? 0.92 : 1.04,
        tilt: nextTilt(isFrame ? 0.75 : 1),
      })
    }
    this.shots.set(index, shots)
    return shots
  }

  /** Where the camera is in a scene, on that scene's own plane. */
  private poseIn(index: number, time: number): Pose {
    const { calm } = this.view
    const act = this.film.acts[index]
    const shots = this.shotsOf(index)
    let pose = this.poseOf(shots[0], act.cut?.from ?? 0, time)
    for (const shot of shots.slice(1)) {
      if (time < shot.at) break
      pose = blend(pose, this.poseOf(shot, shot.at, time), smooth((time - shot.at) / shot.takes))
    }
    if (calm) return pose
    return {
      x: pose.x + sway(time, 1) * pose.span * 0.005,
      y: pose.y + sway(time, 4) * pose.span * 0.004,
      span: pose.span,
      yaw: pose.yaw + sway(time, 2) * 0.9 * RADIANS,
      pitch: pose.pitch + sway(time, 5) * 0.7 * RADIANS,
      roll: pose.roll + sway(time, 3) * 0.4 * RADIANS,
    }
  }

  private poseOf({ focus, set, wide, close, tilt }: Shot, from: number, time: number): Pose {
    const { width, height, centreY, calm } = this.view
    const isTall = height > width
    const aspect = height / width
    const [across, along] = isTall ? [0.89, 0.46] : [0.8, 0.6]
    const isFrame = focus.h > focus.w * aspect * 0.8
    const fit = isFrame
      ? Math.max(focus.w / 0.86, focus.h / (aspect * 0.86))
      : Math.max(focus.w / across, focus.h / (aspect * along), set.closest)
    const since = Math.max(0, time - from)
    // it comes closer once it has arrived, and never quite stops
    const nearer = calm ? 1 : settle((since - 0.25) / 1.9)
    const creep = calm ? 1 : 1 - 0.08 * (1 - Math.exp(-since / 5))
    const turned = calm ? 0 : RADIANS * (1 - 0.4 * (1 - Math.exp(-since / 3.2)))
    const { frame } = set
    const poseAcross = (span: number): Pose => ({
      x: inside(focus.x + focus.w / 2, span, 0.5, frame.x, frame.w, 0.12),
      y: inside(focus.y + focus.h / 2, span * aspect, centreY, frame.y, frame.h, 0.14),
      span,
      yaw: tilt.yaw * turned,
      pitch: tilt.pitch * turned,
      roll: tilt.roll * turned,
    })
    const pose = poseAcross(fit * mix(wide, close, nearer) * creep)
    if (focus === frame) return pose
    // a tilt brings one side closer, and that side of a long line must not get out of the picture
    const nearest = this.excessOf(pose, focus)
    return nearest > 1 ? poseAcross(pose.span * nearest) : pose
  }

  /** How many times too close the camera is to have all of something in the picture. */
  private excessOf(pose: Pose, { x, y, w, h }: Rect) {
    const { centreY } = this.view
    const look = lookThrough(pose, this.view, centreY)
    const corners = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([px, py]) => project(look, px, py))
    return Math.max(
      ...corners.map(([across]) => Math.abs(across - 0.5) / (0.5 - EDGE)),
      ...corners.map(([, down]) => (down < centreY ? (centreY - down) / (centreY - EDGE) : (down - centreY) / (1 - EDGE - centreY)))
    )
  }
}

/**
 * Moves the camera so that it does not look past the edge of an app when there is app left to look
 * at, though never so far that what it came for ends up at the edge of the picture. `length` is
 * what it sees, and `centre` where in that its target is.
 */
function inside(target: number, length: number, centre: number, from: number, size: number, most: number) {
  const start = target - length * centre
  const margin = length * 0.03
  const wanted =
    length > size + margin * 2 ? from + (size - length) / 2 : clamp(start, from - margin, from + size + margin - length)
  return target + clamp(wanted - start, -length * most, length * most)
}
