import { describe, expect, it } from "vitest"
import {
  CHAR_WIDTH,
  ENDING_SECONDS,
  ROW_HEIGHT,
  buildScene,
  cameraAt,
  columnsFor,
  glyphsAt,
  projection,
  terminalColumnsFor,
  type Scene,
} from "@/lib/cinematic/scene"

const meta = { title: "Senja", artist: "Malam", duration: 60 }
const lyrics = [
  { time: 6, text: "Senja turun pelan di ujung jalan" },
  { time: 10, text: "Lampu kota mulai bernyanyi" },
  { time: 10.4, text: "Kau dan aku" },
  { time: 14, text: "" },
  { time: 26, text: "Every little thing that you said to me when the lights went out in the city" },
  { time: 32, text: "夜に駆ける" },
]
const view = { width: 720, height: 1280 }
type Size = typeof view
/** The film as the theme shows it in a picture of this size. */
const filmFor = (size: Size, song = lyrics, about: Parameters<typeof buildScene>[1] = meta, calm = false) =>
  buildScene(
    song,
    { ...about, terminalColumns: terminalColumnsFor(size.width, size.height) },
    columnsFor(size.width, size.height, calm)
  )
const PHONES = [view, { width: 390, height: 552 }, { width: 320, height: 460 }]
const DESKTOPS = [{ width: 1100, height: 700 }, { width: 1500, height: 670 }, { width: 640, height: 600 }]
const textOf = (scene: Scene) =>
  scene.lines.map((line) => line.glyphs.map((glyph) => glyph.ch).join("")).join("\n")
const beatAt = (scene: Scene, time: number) => scene.beats.findIndex((beat) => beat.at === time)

describe("buildScene", () => {
  it("breaks long statements to fit, without losing a letter", () => {
    const wide = buildScene(lyrics, meta, 200)
    const narrow = buildScene(lyrics, meta, 22)
    const letters = (scene: Scene) => textOf(scene).replace(/\s/g, "")
    expect(letters(narrow)).toBe(letters(wide))
    expect(narrow.lines.length).toBeGreaterThan(wide.lines.length)
    for (const { glyphs } of narrow.lines) {
      const last = glyphs[glyphs.length - 1]
      if (last) expect(last.col).toBeLessThan(22)
    }
    // a chain of calls is broken before a dot, the way a formatter does it
    expect(textOf(narrow)).toMatch(/\n\.thatYou\(said\)/)
  })

  it("cuts a Japanese line only when it does not fit on a row of its own", () => {
    const rowsOf = (text: string) =>
      textOf(buildScene([{ time: 1, text }], meta, 20)).split("\n").filter((row) => /[夜に駆ける]/.test(row))
    expect(rowsOf("夜に駆ける")).toEqual(['"夜に駆ける";'])
    expect(rowsOf("夜に駆ける".repeat(4)).length).toBeGreaterThan(2)
  })

  it("gives a very long word somewhere to go", () => {
    const scene = buildScene([{ time: 1, text: "a".repeat(80) }], meta, 22)
    expect(textOf(scene).replace(/[^a]/g, "").length).toBeGreaterThanOrEqual(80)
  })

  it("shows every word while its own line is sung, in order", () => {
    const scene = buildScene(lyrics, meta, 40)
    const beat = scene.beats[beatAt(scene, 6)]
    const glyphs = scene.lines.flatMap((line) => line.glyphs).filter((glyph) => glyph.at >= 6 && glyph.at < 9.5)
    expect(glyphs[0].at).toBe(6)
    expect(beat.typedTo).toBeLessThan(10)
    glyphs.reduce((previous, glyph) => {
      if (glyph.ch !== " ") expect(glyph.at).toBeGreaterThanOrEqual(previous - 0.15)
      return glyph.at
    }, 6)
  })

  it("has the title written before the singing starts", () => {
    const scene = buildScene(lyrics, meta, 40)
    expect(scene.beats[0].kind).toBe("intro")
    expect(scene.beats[0].typedTo).toBeLessThan(6)
    // and at once when there is no time for it
    const abrupt = buildScene([{ time: 0, text: "one" }], meta, 40)
    expect(abrupt.beats[0].typedTo).toBeLessThanOrEqual(0.15)
  })

  it("ends in the terminal, after the last word", () => {
    const scene = buildScene(lyrics, meta, 40)
    const outro = scene.beats[scene.beats.length - 1]
    const lastLine = scene.beats[scene.beats.length - 2]
    expect(outro.kind).toBe("outro")
    expect(outro.at).toBeGreaterThan(lastLine.typedTo)
    const text = scene.terminal.map((line) => line.glyphs.map((glyph) => glyph.ch).join("")).join("\n")
    expect(text).toContain("node senja.js")
    expect(text).toContain("5 lines in 1m 00s")
  })

  it("looks back at the code first when the music goes on, and is not done before the song", () => {
    const short = buildScene(lyrics, { ...meta, duration: 40 }, 40)
    expect(short.beats.slice(-2).map((beat) => beat.kind)).toEqual(["line", "outro"])
    const long = buildScene(lyrics, { ...meta, duration: 95 }, 40)
    expect(long.beats.slice(-3).map((beat) => beat.kind)).toEqual(["line", "pause", "outro"])
    expect(long.beats[long.beats.length - 1].at).toBeCloseTo(85)
    const done = long.terminal[long.terminal.length - 1].glyphs[0]
    expect(done.ch).toBe("✓")
    expect(done.at).toBeCloseTo(92.6)
  })

  it("films a repeated line the same way, but never twice in a row", () => {
    const scene = buildScene(
      ["one two", "three four", "one two", "one two"].map((text, index) => ({ time: 5 + index * 3, text })),
      meta,
      40
    )
    const [first, , third, fourth] = scene.beats.filter((beat) => beat.kind === "line")
    expect(third.shot).toBe(first.shot)
    expect(fourth.shot).not.toBe(third.shot)
  })

  it("copes with a song without lines", () => {
    const scene = buildScene([], meta, 40)
    expect(scene.beats.map((beat) => beat.kind)).toEqual(["intro"])
    expect(Number.isFinite(cameraAt(scene, view, 10).scale)).toBe(true)
  })
})

describe("the ending of a song that is played", () => {
  /** The words stop at 23 s, and the music `rest` seconds later. */
  const endingWith = (rest: number) =>
    buildScene(
      [
        { time: 10, text: "Lampu kota mulai bernyanyi" },
        { time: 20, text: "Senja turun pelan di ujung jalan" },
        { time: 23, text: "" },
      ],
      { ...meta, duration: 23 + rest },
      40
    )

  it("hurries when there is little music left, but is always whole", () => {
    // from 5 s on the pause is written down first, which takes a little of it
    for (const rest of [1.5, 2, 3, 4, 5.5, 8]) {
      const scene = endingWith(rest)
      const outro = scene.beats[scene.beats.length - 1]
      expect(outro.kind).toBe("outro")
      // not before the last words are over, and never slower than it has to be
      expect(outro.at - outro.lead).toBeGreaterThanOrEqual(23 - 1e-9)
      expect(outro.tail).toBeCloseTo(1.1 * Math.min(1, rest / ENDING_SECONDS))
      const done = scene.terminal[scene.terminal.length - 1].glyphs[0]
      expect(done.ch).toBe("✓")
      expect(23 + rest - done.at).toBeGreaterThan(rest * 0.25)
      expect(scene.end).toBe(23 + rest)
    }
  })

  it("is left out when it would only be a flash: the camera stays at the last words", () => {
    for (const rest of [0, 0.5, 1.4]) {
      const scene = endingWith(rest)
      expect(scene.terminal).toEqual([])
      expect(scene.beats[scene.beats.length - 1].kind).toBe("line")
      const camera = cameraAt(scene, view, 23 + rest)
      expect(scene.beats[camera.beat].at).toBe(20)
    }
  })
})

describe("the ending of a clip", () => {
  const terminalOf = (scene: Scene) =>
    scene.terminal.map((line) => line.glyphs.map((glyph) => glyph.ch).join("")).join("\n")

  it("is there wherever the clip stops, and takes the time it needs", () => {
    for (const [last, end] of [[0, 10], [1, 11], [2, 14], [4, 32], [5, 60]]) {
      const scene = buildScene(lyrics, meta, 40, { last, end })
      const outro = scene.beats[scene.beats.length - 1]
      expect(outro.kind).toBe("outro")
      expect(scene.end).toBeGreaterThanOrEqual(end)
      expect(scene.end - outro.at).toBeGreaterThan(ENDING_SECONDS - 0.4)
      expect(scene.end - end).toBeLessThanOrEqual(ENDING_SECONDS)
      const done = scene.terminal[scene.terminal.length - 1].glyphs[0]
      expect(scene.end - done.at).toBeGreaterThan(1.2)
    }
  })

  it("lets a long last note finish before the music starts to fade", () => {
    const held = [{ time: 20, text: "Pulang" }, { time: 23.5, text: "Sebelum malam" }]
    expect(buildScene(held, meta, 40, { last: 0, end: 24 }).end).toBeCloseTo(23.5 + ENDING_SECONDS)
  })

  it("goes on after the music when the song stops with its last words", () => {
    const abrupt = [{ time: 50, text: "Pulang sebelum malam" }, { time: 53, text: "" }]
    const scene = buildScene(abrupt, { ...meta, duration: 53 }, 40, { last: 1, end: 53 })
    expect(scene.end).toBeCloseTo(53 + ENDING_SECONDS)
  })

  it("does not show what is sung after it, and still sums up the whole song", () => {
    const scene = buildScene(lyrics, meta, 40, { last: 1, end: 11 })
    expect(textOf(scene)).toMatch(/lampu/i)
    expect(textOf(scene)).not.toMatch(/kau/i)
    expect(terminalOf(scene)).toContain("5 lines in 1m 00s")
  })

  it("films the lines before it as when the song is played", () => {
    const whole = buildScene(lyrics, meta, 40)
    const clip = buildScene(lyrics, meta, 40, { last: 2, end: 14 })
    for (const time of [1, 6.2, 8, 10.2]) {
      expect(cameraAt(clip, view, time)).toEqual(cameraAt(whole, view, time))
    }
  })
})

describe("cameraAt", () => {
  it.each([view, DESKTOPS[0]])("never jumps, not even between lines that follow at once ($width×$height)", (size) => {
    const scene = filmFor(size)
    let previous = cameraAt(scene, size, 0)
    for (let time = 1 / 60; time < 45; time += 1 / 60) {
      const camera = cameraAt(scene, size, time)
      for (const key of ["x", "y", "scale", "yaw", "pitch", "roll", "lampX", "lampY"] as const) {
        expect(Number.isFinite(camera[key])).toBe(true)
      }
      // 0.4 s between two lines: quick, but still a move and not a cut
      expect(Math.abs(camera.y - previous.y)).toBeLessThan(2.5)
      expect(Math.abs(camera.yaw - previous.yaw)).toBeLessThan(0.12)
      expect(Math.abs(Math.log(camera.scale / previous.scale))).toBeLessThan(0.15)
      previous = camera
    }
  })

  it("is on its way before a line starts and there soon after", () => {
    const scene = buildScene(lyrics, meta, 40)
    const index = beatAt(scene, 6)
    expect(cameraAt(scene, view, 5.7).beat).toBe(index)
    expect(cameraAt(scene, view, 5.7).arrival).toBeLessThan(0.2)
    expect(cameraAt(scene, view, 6).arrival).toBeGreaterThan(0.25)
    expect(cameraAt(scene, view, 6.8).arrival).toBe(1)
  })

  it("keeps a whole statement in a wide picture for people who want less motion", () => {
    for (const size of DESKTOPS) {
      const scene = filmFor(size, lyrics, meta, true)
      const out = new Float64Array(6)
      for (const beat of scene.beats) {
        const time = beat.kind === "intro" ? 3 : beat.typedTo
        const { at } = projection(cameraAt(scene, size, time, true), size)
        for (const [x, y] of [
          [beat.left, beat.top],
          [beat.right, beat.top],
          [beat.left, beat.bottom],
          [beat.right, beat.bottom],
        ]) {
          expect(at(x, y, 0, out)).toBe(true)
          expect(out[4]).toBeGreaterThan(-size.width * 0.02)
          expect(out[4]).toBeLessThan(size.width * 1.02)
          expect(out[5]).toBeGreaterThan(0)
          expect(out[5]).toBeLessThan(size.height)
        }
      }
    }
  })

  it("follows a line that is wider than the picture instead of breaking it", () => {
    for (const size of [...PHONES, ...DESKTOPS]) {
      const scene = filmFor(size)
      // one row per lyric, and none of them a continuation
      expect(scene.lines.every((line) => line.number !== null)).toBe(true)
      const out = new Float64Array(6)
      for (const beat of scene.beats.filter((item) => item.kind === "line")) {
        const row = scene.lines[Math.round(beat.top / ROW_HEIGHT)]
        const next = scene.beats[scene.beats.indexOf(beat) + 1]
        for (let time = beat.at; time < Math.min(beat.typedTo + 1, next.at - next.lead); time += 0.05) {
          const shown = row.glyphs.filter((glyph) => glyph.at <= time)
          const caret = (shown[shown.length - 1].col + 1) * CHAR_WIDTH
          const camera = cameraAt(scene, size, time)
          if (camera.arrival < 1) continue
          projection(camera, size).at(caret, (beat.top + beat.bottom) / 2, 0, out)
          expect(out[4]).toBeGreaterThan(0)
          expect(out[4]).toBeLessThan(size.width)
        }
        // some twenty-five letters across on a phone, and large ones on a desktop: not a whole statement
        // shrunk to fit
        const least = Math.min(45, size.width / 18)
        expect(cameraAt(scene, size, beat.typedTo).scale).toBeGreaterThan(least)
      }
    }
  })

  it("travels along with a long line on a desktop too", () => {
    for (const size of DESKTOPS) {
      const scene = filmFor(size)
      const beat = scene.beats[beatAt(scene, 26)]
      const [from, to] = [cameraAt(scene, size, beat.at + beat.tail).x, cameraAt(scene, size, beat.typedTo + 0.5).x]
      expect(to - from).toBeGreaterThan((beat.right - beat.left) * 0.5)
    }
  })

  it.each([
    { width: 1366, height: 768, medium: 0.9, long: 2.4 },
    // a smaller picture can move faster before it hurts
    { width: 390, height: 844, medium: 1.6, long: 3.6 },
  ])("is easy on the eyes, also between two lines ($width×$height)", ({ medium, long, ...size }) => {
    /** The most the picture moves, in its own width per second. */
    const fastest = (texts: string[]) => {
      const song = Array.from({ length: 9 }, (_, index) => ({ time: 5 + index * 2.6, text: texts[index % texts.length] }))
      const scene = filmFor(size, song)
      const out = new Float64Array(6)
      let most = 0
      for (let time = 8; time < 27; time += 1 / 60) {
        const { x, y } = cameraAt(scene, size, time)
        const spots = [time, time + 1 / 60].map((at) => {
          projection(cameraAt(scene, size, at), size).at(x, y, 0, out)
          return [out[4], out[5]]
        })
        most = Math.max(most, (Math.hypot(spots[1][0] - spots[0][0], spots[1][1] - spots[0][1]) * 60) / size.width)
      }
      return most
    }
    expect(fastest(["Lampu kota perlahan padam", "Aku masih di sini menunggu", "Where did you go tonight"])).toBeLessThan(medium)
    expect(fastest(["Kutulis namamu di setiap halaman yang tak pernah kau baca", "Pulang"])).toBeLessThan(long)
  })

  it("keeps a word in the picture until the next one is there, however close it gets", () => {
    const words = [
      "I will stay",
      "Senja turun pelan di ujung jalan",
      "Kau dan aku menunggu hujan",
      "Every little thing that you said to me",
      "Never let me go",
      "Biar waktu berhenti di sini",
    ]
    for (const gap of [2, 4, 7]) {
      const song = words.map((text, index) => ({ time: 5 + index * gap, text }))
      for (const size of [...PHONES, { width: 390, height: 700 }, ...DESKTOPS]) {
        const scene = filmFor(size, song)
        const out = new Float64Array(6)
        for (const beat of scene.beats.filter((item) => item.kind === "line")) {
          beat.stops.forEach((_, index) => {
            const next = beat.stops[index + 1]?.at ?? beat.typedTo + 0.1
            const camera = cameraAt(scene, size, next)
            if (camera.arrival < 1) return
            const start = beat.stops[index - 1]?.x ?? beat.left
            projection(camera, size).at(start + CHAR_WIDTH / 2, (beat.top + beat.bottom) / 2, 0, out)
            expect(out[4]).toBeGreaterThan(-size.width * 0.03)
          })
        }
      }
    }
  })

  it("films a short line on a phone from closer by than a long one", () => {
    const song = ["I will stay", "Every little thing that you said to me"].map((text, index) => ({
      time: 5 + index * 4,
      text,
    }))
    const scene = buildScene(song, meta, columnsFor(view.width, view.height))
    const [short, long] = scene.beats.filter((beat) => beat.kind === "line")
    const scaleAt = (beat: typeof short) => cameraAt(scene, view, beat.typedTo).scale
    expect(scaleAt(short)).toBeGreaterThan(scaleAt(long) * 1.15)
  })

  it("keeps the whole terminal in the picture on a phone", () => {
    const size = { width: 390, height: 552 }
    const scene = buildScene(lyrics, meta, columnsFor(size.width, size.height))
    const outro = scene.beats[scene.beats.length - 1]
    const { at } = projection(cameraAt(scene, size, outro.typedTo), size)
    const out = new Float64Array(6)
    for (const x of [outro.left, outro.right]) {
      at(x, outro.top, 0, out)
      expect(out[4]).toBeGreaterThan(0)
      expect(out[4]).toBeLessThan(size.width)
    }
  })

  it("stays straight for people who want less motion", () => {
    const scene = buildScene(lyrics, meta, 40)
    for (const time of [1, 6.1, 11, 27, 40]) {
      const camera = cameraAt(scene, view, time, true)
      expect([camera.yaw, camera.pitch, camera.roll]).toEqual([0, 0, 0])
    }
  })
})

describe("the cover in the terminal", () => {
  const withCover = { ...meta, hasCover: true }
  const outroOf = (scene: Scene) => scene.beats[scene.beats.length - 1]
  const rowOf = (scene: Scene, text: string) =>
    scene.terminal.findIndex((line) => line.glyphs.map((glyph) => glyph.ch).join("").includes(text))

  it("is above the title on a phone, and next to it where there is room", () => {
    const phone = filmFor({ width: 390, height: 700 }, lyrics, withCover)
    const top = (row: number) => (phone.terminalTop + row) * ROW_HEIGHT
    expect(phone.art!.top).toBeGreaterThanOrEqual(top(1))
    expect(phone.art!.top + phone.art!.size).toBeLessThanOrEqual(top(rowOf(phone, "Senja")))

    const wide = filmFor({ width: 1366, height: 700 }, lyrics, withCover)
    const title = wide.terminal[rowOf(wide, "Senja")].glyphs[0]
    expect(title.col * CHAR_WIDTH).toBeGreaterThan(wide.art!.left + wide.art!.size)
    expect((wide.terminalTop + rowOf(wide, "✓")) * ROW_HEIGHT).toBeGreaterThanOrEqual(wide.art!.top + wide.art!.size)
  })

  it("is whole before the last row, inside the window, however little time there is", () => {
    for (const size of [{ width: 390, height: 700 }, { width: 1366, height: 700 }]) {
      for (const duration of [35, 36, 60, 95]) {
        const scene = filmFor(size, lyrics, { ...withCover, duration })
        const { art, terminal } = scene
        const { left, right, top, bottom, kind } = outroOf(scene)
        expect(kind).toBe("outro")
        expect(art!.to).toBeLessThanOrEqual(terminal[terminal.length - 1].glyphs[0].at)
        expect(art!.to).toBeLessThan(scene.end)
        expect(art!.left).toBeGreaterThan(left)
        expect(art!.left + art!.size).toBeLessThan(right)
        expect(art!.top).toBeGreaterThan(top)
        expect(art!.top + art!.size).toBeLessThan(bottom)
      }
    }
  })

  it("leaves the terminal below the brand in a video, even with a long title", () => {
    const title = "Malam Yang Tidak Pernah Selesai Kita Bicarakan"
    const scene = buildScene(lyrics, { ...withCover, title }, columnsFor(view.width, view.height), { last: 2, end: 14 })
    const { left, right, top, bottom } = outroOf(scene)
    const out = new Float64Array(6)
    const { at } = projection(cameraAt(scene, view, scene.end), view, 0.47)
    for (const [x, y] of [[left, top], [right, top], [left, bottom], [right, bottom]]) {
      at(x, y, 0, out)
      expect(out[5]).toBeGreaterThan(view.height * 0.18)
      expect(out[5]).toBeLessThan(view.height * 0.82)
    }
  })

  it("takes no room when there is none", () => {
    const scene = buildScene(lyrics, meta, 40)
    expect(scene.art).toBeNull()
    expect(scene.terminal).toHaveLength(4)
  })
})

describe("a long title or artist in the terminal", () => {
  /** The rows between the cover, or the command, and the last one. */
  const namesOf = (about: Partial<typeof meta>, size: Size = view) => {
    const { terminal } = filmFor(size, lyrics, { ...meta, hasCover: true, ...about })
    const rows = terminal.slice(1, -1).filter((line) => line.glyphs.length > 0)
    return {
      rows: rows.map((line) => line.glyphs.map((glyph) => glyph.ch).join("")),
      starts: new Set(rows.map((line) => line.glyphs[0].col)),
    }
  }

  it("goes over two rows of about the same length, which start below each other", () => {
    const { rows, starts } = namesOf({ title: "Merry Christmas, Please Don't Call" })
    expect(rows).toEqual(["Merry Christmas,", "Please Don't Call", "Malam"])
    expect(starts.size).toBe(1)
  })

  it("cuts a list of artists between two names", () => {
    expect(namesOf({ artist: "Ariana Grande & Justin Bieber" }).rows).toEqual([
      "Senja", "Ariana Grande &", "Justin Bieber",
    ])
    const artist = "88rising, Joji, Rich Brian, AUGUST 08, George Miller, Maurice Powell, Ray Jacobs"
    expect(namesOf({ artist }).rows).toEqual(["Senja", "88rising, Joji, Rich Brian,", "AUGUST 08, George Miller, …"])
  })

  it("rather splits a name than leaves one out", () => {
    const artist = "Alexandra Whitfield, Bernard Thornton, Clara Hughes"
    expect(namesOf({ artist }).rows.slice(1).join(" ")).toBe(artist)
  })

  it.each([
    ["words", "A Very Long Title That Goes On And On Until Nobody Remembers How It Started"],
    ["one word", "Pneumonoultramicroscopicsilicovolcanoconiosis".repeat(2)],
    ["Japanese", "夜に駆ける".repeat(9)],
  ])("ends in an ellipsis when even that is too short: %s", (_, title) => {
    const { rows } = namesOf({ title })
    expect(rows).toHaveLength(3)
    expect(rows[1].endsWith("…")).toBe(true)
    expect(title.startsWith(rows[0])).toBe(true)
  })

  it("stays next to the cover, and shows as much in a narrow window as in a wide one", () => {
    const title = "Merry Christmas, Please Don't Call"
    for (const size of DESKTOPS) {
      const { rows, starts } = namesOf({ title }, size)
      expect(rows.slice(0, -1).join(" ")).toBe(title)
      expect(starts.size).toBe(1)
    }
  })
})

describe("a pause", () => {
  // from 14 to 26, so twelve seconds
  const scene = buildScene(lyrics, meta, 40)
  const line = scene.lines.find((item) => item.countdown)!
  const textAt = (time: number) => glyphsAt(line, time).map((glyph) => glyph.ch).join("")

  it("counts down to the next line", () => {
    expect(textAt(14)).toBe("await pause(12);")
    expect(textAt(15.5)).toBe("await pause(11);")
    expect(textAt(16.5)).toBe("await pause(10);")
    expect(textAt(17.5)).toBe("await pause(9);")
    expect(textAt(25.9)).toBe("await pause(1);")
    expect(textAt(26)).toBe("await pause(0);")
    expect(textAt(50)).toBe("await pause(0);")
  })

  it("closes the gap that a digit leaves, and lights up only the digits that change", () => {
    const ten = glyphsAt(line, 16.5)
    const nine = glyphsAt(line, 17.5)
    nine.forEach((glyph, index) => {
      if (index > 0) expect(glyph.col).toBe(nine[index - 1].col + 1)
    })
    const digits = (glyphs: typeof ten) => glyphs.filter((glyph) => glyph.kind === "number").map((glyph) => glyph.at)
    expect(digits(ten)[0]).toBeLessThan(15)
    expect(digits(ten)[1]).toBe(16)
    expect(digits(nine)).toEqual([17])
  })

  it("dims the light until the singing is back", () => {
    const lightAt = (time: number, calm = false) => cameraAt(scene, view, time, calm).light
    expect(lightAt(12)).toBe(1)
    expect(lightAt(20.9)).toBeLessThan(0.5)
    expect(lightAt(27)).toBeGreaterThan(1)
    expect(lightAt(31)).toBeCloseTo(1, 1)
    // without the beating and the flare for people who want less motion
    expect(lightAt(20.01, true)).toBeCloseTo(lightAt(20.99, true))
    expect(lightAt(27, true)).toBe(1)
  })
})

describe("projection", () => {
  const camera = { x: 3, y: 4, scale: 50, yaw: 0, pitch: 0, roll: 0, lampX: 0, lampY: 0, light: 1, drop: 0, focus: 1, beat: 0, arrival: 1 }
  const out = new Float64Array(6)

  it("is a plain scale when looked at straight", () => {
    projection(camera, view).at(3 + CHAR_WIDTH, 4 + ROW_HEIGHT, 0, out)
    expect([...out].map((value) => Math.round(value * 100) / 100)).toEqual([50, 0, 0, 50, 390, 717.5])
  })

  it("has the slant of the real perspective at every point", () => {
    const { at } = projection({ ...camera, yaw: 0.4, pitch: -0.3, roll: 0.1 }, view)
    const step = 1e-4
    const near = new Float64Array(6)
    at(6, 2, 0.5, out)
    at(6 + step, 2, 0.5, near)
    expect((near[4] - out[4]) / step).toBeCloseTo(out[0], 1)
    expect((near[5] - out[5]) / step).toBeCloseTo(out[1], 1)
    at(6, 2 + step, 0.5, near)
    expect((near[4] - out[4]) / step).toBeCloseTo(out[2], 1)
    expect((near[5] - out[5]) / step).toBeCloseTo(out[3], 1)
  })

  it("does not draw what is behind the camera", () => {
    expect(projection(camera, view).at(3, 4, -1000, out)).toBe(false)
  })
})
