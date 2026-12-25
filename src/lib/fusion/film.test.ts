import { describe, expect, it } from "vitest"
import { CAST, actAt, buildFilm, wordsOf, type Film, type Shape } from "@/lib/fusion/film"

const words = "senja kota hujan lampu jalan pulang never leave the light on tonight".split(" ")
const lyrics = Array.from({ length: 40 }, (_, i) => ({
  time: 8 + i * 3.1 + (i > 20 ? 18 : 0),
  text: Array.from({ length: 3 + (i % 5) }, (_, k) => words[(i * 5 + k * 3) % words.length]).join(" "),
}))
const song = { title: "Senja", artist: "Malam", duration: 170 }
const seeds = Array.from({ length: 40 }, (_, seed) => seed * 7919)
const sceneNames = (film: Film) => film.acts.map((act) => act.scene).join()
const film = (seed: number, shape: Shape = "tall") => buildFilm(lyrics, song, shape, seed)

describe("buildFilm", () => {
  it("is the same film for the same seed, and another one for another", () => {
    expect(film(7)).toEqual(film(7))
    expect(new Set(seeds.map((seed) => sceneNames(film(seed)))).size).toBeGreaterThan(30)
  })

  it("only has scenes that fit the shape, and never the same one twice in a row", () => {
    for (const shape of ["tall", "wide"] as const) {
      const fitting = CAST.filter((scene) => scene.fits.includes(shape)).map((scene) => scene.id)
      const seen = new Set<string>()
      for (const seed of seeds) {
        film(seed, shape).acts.forEach((act, index, acts) => {
          expect(fitting).toContain(act.scene)
          expect(act.scene).not.toBe(acts[index - 1]?.scene)
          seen.add(act.scene)
        })
      }
      expect([...seen].sort()).toEqual([...fitting].sort())
    }
  })

  it("goes through most of the scenes before one comes back", () => {
    // how many scenes later the same one is on again, on average
    const gaps = seeds.flatMap((seed) => {
      const names = film(seed).acts.map((act) => act.scene)
      return names.flatMap((name, index) => {
        const before = names.lastIndexOf(name, index - 1)
        return index > 0 && before >= 0 ? [index - before] : []
      })
    })
    expect(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length).toBeGreaterThan(4)
  })

  it("shows every line once, in order, with its scene on before it is over", () => {
    for (const seed of seeds) {
      const { acts } = film(seed)
      const lines = acts.filter((act) => !act.isTitle).flatMap((act) => act.lines)
      expect(lines.map((line) => line.text)).toEqual(lyrics.map((line) => line.text))
      for (const act of acts.slice(1)) {
        const [first] = act.lines
        expect(act.cut?.from).toBeLessThan(first.at)
        expect(act.cut?.to).toBeLessThan(first.until)
      }
    }
  })

  it("has at most one neighbour as a picture in a scene, on the side the camera goes to", () => {
    for (const seed of seeds) {
      film(seed).acts.forEach((act, index, acts) => {
        const next = acts[index + 1]
        expect(act.picture === "last").toBe(act.cut?.kind === "outof")
        expect(act.picture === "next").toBe(next?.cut?.kind === "into")
      })
    }
  })

  it("opens with the title when there is time, and shows it again in a long pause", () => {
    const { acts } = film(3)
    expect(acts[0].isTitle).toBe(true)
    expect(acts.filter((act) => act.isTitle).length).toBeGreaterThan(1)
    const early = buildFilm([{ time: 0.4, text: "langsung mulai" }], song, "tall", 3)
    expect(early.acts[0].isTitle).toBe(false)
  })

  it("keeps the scenes of the whole song in a video that stops earlier", () => {
    for (const seed of seeds) {
      const whole = film(seed)
      const clip = buildFilm(lyrics, song, "tall", seed, { last: 15, end: lyrics[16].time })
      expect(sceneNames(whole).startsWith(sceneNames({ ...clip, acts: clip.acts.slice(0, -1) }))).toBe(true)
      expect(clip.acts[clip.acts.length - 1].lines.at(-1)?.text).toBe(lyrics[15].text)
    }
  })

  it("copes with songs that have no words, no artist, or lines on top of each other", () => {
    expect(buildFilm([], song, "wide", 1).acts).toHaveLength(1)
    expect(buildFilm([{ time: 5, text: "" }], { ...song, title: "", artist: "" }, "tall", 1).acts).toHaveLength(1)
    const pile = [1, 1, 1, 1.05].map((time) => ({ time, text: "sama" }))
    for (const act of buildFilm(pile, song, "tall", 1).acts) {
      for (const line of act.lines) expect(line.typedTo).toBeGreaterThan(line.at)
    }
  })
})

describe("actAt", () => {
  it("is on the way to a scene as soon as the camera leaves the last one", () => {
    const whole = film(5)
    whole.acts.slice(1).forEach((act, index) => {
      expect(actAt(whole, (act.cut?.from ?? 0) - 0.01)).toBe(index)
      expect(actAt(whole, (act.cut?.from ?? 0) + 0.01)).toBe(index + 1)
    })
  })
})

describe("wordsOf", () => {
  it("writes the words one after the other, within the time there is", () => {
    const list = wordsOf("never leave the light", 10, 12)
    expect(list.map((word) => word.text)).toEqual(["never", "leave", "the", "light"])
    expect(list[0].from).toBe(10)
    list.slice(1).forEach((word, index) => expect(word.from).toBeGreaterThan(list[index].to))
    expect(list[3].to).toBeLessThanOrEqual(12)
  })

  it("can break a language without spaces after any letter", () => {
    expect(wordsOf("夜の街 light", 0, 1).map(({ text, glued }) => [text, glued])).toEqual([
      ["夜", false],
      ["の", true],
      ["街", true],
      ["light", false],
    ])
  })
})
