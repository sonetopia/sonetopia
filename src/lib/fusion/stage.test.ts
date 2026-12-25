import { describe, expect, it } from "vitest"
import type { Measure } from "@/lib/fusion/brush"
import { lookThrough, project } from "@/lib/fusion/camera"
import { buildFilm, shapeOf } from "@/lib/fusion/film"
import { SCENES } from "@/lib/fusion/scenes"
import { Stage } from "@/lib/fusion/stage"

const lyrics = [
  "Aku masih di sini menunggu kabarmu",
  "Pulang",
  "Kutulis namamu di setiap halaman buku harian yang tak pernah kau baca",
  "Where did you go without a word",
  "夜の街を歩いて君を探している",
  "Tell me why the night is so long",
].flatMap((text, index, all) => [0, 1, 2].map((round) => ({ time: 6 + (index + round * all.length) * 3, text })))
  .sort((a, b) => a.time - b.time)
const song = { title: "Sebelum Pagi", artist: "Senja Malam", duration: 66 }
/** About as wide as the letters of these faces are. */
const measure: Measure = (text, _, size) =>
  Array.from(text).reduce((sum, letter) => sum + (letter > "\u2e80" ? 1 : 0.52), 0) * size

describe("Stage", () => {
  it("has all of a line in the picture once it is written, whatever the film", () => {
    // gathered first: thousands of assertions take far longer than the films themselves
    const cutOff = new Set<string>()
    let checked = 0
    for (const view of [{ width: 390, height: 844 }, { width: 720, height: 1280 }, { width: 1600, height: 900 }]) {
      for (let seed = 1; seed <= 60; seed += 1) {
        const film = buildFilm(lyrics, song, shapeOf(view), seed)
        const setting = { ...song, shape: film.shape, cover: null, tint: [255, 170, 90] as [number, number, number] }
        const stage = new Stage(film, setting, { ...view, centreY: 0.47, calm: false }, measure)
        film.acts.forEach((act, index) => {
          const { lines } = SCENES[act.scene](act, setting, measure)
          act.lines.forEach((line, row) => {
            const camera = stage.cameraAt(line.typedTo)
            // a very short line is still being written while the camera is on its way
            if (camera.act !== index || camera.isCutting) return
            const look = lookThrough(camera.pose, view, 0.47)
            const { x, y, w, h } = lines[row]
            for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
              checked += 1
              if (project(look, px, py).some((at) => at < -0.02 || at > 1.02)) {
                cutOff.add(`${act.scene}, seed ${seed}, "${line.text}"`)
              }
            }
          })
        })
      }
    }
    expect([...cutOff]).toEqual([])
    expect(checked).toBeGreaterThan(5000)
  })
})
