import { describe, expect, it } from "vitest"
import {
  buildCodeDocument,
  formatLyricAsCode,
  glitchText,
  lineProgressAt,
  lyricToStatement,
  splitLyricSections,
  toCamelName,
  toCodeFilename,
} from "@/lib/animated-lyrics"

const render = (tokens: ReturnType<typeof formatLyricAsCode>) =>
  tokens.map((t) => t.text).join("")

describe("animated-lyrics helpers", () => {
  it("clamps lineProgressAt between 0 and 1 across normal and boundary positions", () => {
    const lines = [
      { time: 10, text: "first" },
      { time: 14, text: "second" },
    ]
    expect(lineProgressAt(lines, -1, 5, 30)).toBe(0)
    expect(lineProgressAt(lines, 0, 12, 30)).toBeCloseTo(0.5)
    expect(lineProgressAt(lines, 0, 20, 30)).toBe(1)
    expect(lineProgressAt(lines, 1, 22, 30)).toBeCloseTo(0.5)
  })

  it("slugifies track titles into virtual code filenames", () => {
    expect(toCodeFilename("Bohemian Rhapsody (Remastered)")).toBe("bohemian-rhapsody-remastered.js")
    expect(toCodeFilename("!!!")).toBe("track.js")
  })

  it("compiles lyric words directly into fluent method-chain code syntax", () => {
    expect(render(formatLyricAsCode(""))).toBe("// ♪ ...")
    expect(render(formatLyricAsCode("Do you think I've forgotten"))).toBe(
      '.do(you).think("I\'ve forgotten")'
    )
    expect(render(formatLyricAsCode("About you"))).toBe(".about(you)")
    expect(render(formatLyricAsCode("You broke my heart"))).toBe('you.broke("my heart")')
    expect(render(formatLyricAsCode("In the middle of the night"))).toBe(
      '.in(the.middle).of("the night")'
    )
    expect(render(formatLyricAsCode("And there was something about you"))).toBe(
      "&& there.was(something).about(you)"
    )
    expect(render(formatLyricAsCode("Don't let me go"))).toBe("!let(me).go()")
  })

  it("returns original text at intensity 0 and deterministic output when glitched", () => {
    expect(glitchText("hello world", 1, 0)).toBe("hello world")
    const a = glitchText("hello world", 7, 0.8)
    const b = glitchText("hello world", 7, 0.8)
    expect(a).toBe(b)
    expect(a).not.toBe("hello world")
    // Glyph swaps are one-for-one, so word boundaries never move.
    expect(a).toHaveLength("hello world".length)
    expect(a.indexOf(" ")).toBe(5)
  })

  it("splits sections once and shares them with the code document", () => {
    const lines = [
      { time: 0, text: "" },
      { time: 5, text: "a one" },
      { time: 8, text: "a two" },
      { time: 11, text: "" },
      { time: 15, text: "hold me" },
      { time: 18, text: "let go" },
      { time: 40, text: "hold me" },
      { time: 43, text: "let go" },
    ]
    const sections = splitLyricSections(lines)
    expect(sections.map((s) => s.name)).toEqual(["verse1", "chorus", "chorus2"])
    expect(sections.flatMap((s) => s.indices)).toEqual(lines.map((_, i) => i))
  })

  it("builds camelCase identifiers that are never reserved words", () => {
    expect(toCamelName("Don't let me go")).toBe("dontLetMe")
    expect(toCamelName("In")).toBe("inLine")
    expect(toCamelName("99 problems")).toBe("_99Problems")
    expect(toCamelName("!!!")).toBe("line")
  })

  it("compiles lyrics directly into poetic JS expressions without generic wrappers", () => {
    expect(render(lyricToStatement("", 4230))).toBe("await pause(4);")
    expect(render(lyricToStatement("(ooh, ooh)", 2000))).toBe("// (ooh, ooh)")
    expect(render(lyricToStatement("Make my way to your heart", 2000))).toMatch(/makeMyWay/)
    expect(render(lyricToStatement("I get the chance", 2000))).toMatch(/i\.get\(theChance\)/)
    expect(render(lyricToStatement("Hold me close before I go", 2000))).toContain(".before(() =>")
    expect(render(lyricToStatement("Do you remember?", 2000))).toMatch(/^return .*remember\(\);$/)
    expect(render(lyricToStatement("This holiday is so cold", 2000))).toMatch(/this\.holiday/)
    // Same lyric, same statement: a chorus reads identically every time.
    expect(render(lyricToStatement("Hold me closer", 1000))).toBe(
      render(lyricToStatement("Hold me closer", 1000))
    )

    // No generic string-wrapper crutches (`console.log`, `console.warn`, `sing`, `heart.say`).
    const crutches = /\b(console\.(log|warn)|sing\(|heart\.say\(|ask\()\b/
    for (const line of [
      "You broke my heart",
      "Do you remember?",
      "Never gonna give you up",
      "I still believe",
      "Please don't call",
    ]) {
      expect(render(lyricToStatement(line, 3000))).not.toMatch(crutches)
    }
  })

  it("lays a song out as an async source file with imports, sections, and contextual inlay pills", () => {
    const lines = [
      { time: 0, text: "" },
      { time: 5, text: "Pick up the phone" },
      { time: 8, text: "Thinking about you" },
      { time: 11, text: "" },
      { time: 15, text: "Hold me closer" },
      { time: 18, text: "I miss you" },
      { time: 30, text: "Another day goes by" },
      { time: 33, text: "Hold me closer" },
      { time: 36, text: "I miss you" },
    ]
    const rows = buildCodeDocument(lines, { title: "Song", artist: "Band", duration: 60 })
    const text = rows.map((row) => render(row.tokens))

    expect(text[0]).toMatch(/^import \{/)
    expect(text).toContain("/** Song — Band */")
    expect(text).toContain("async function verse1() {")
    expect(text).toContain("async function chorus() {")
    expect(text[text.length - 1]).toBe("}")
    expect(text.filter((line) => line === "")).toHaveLength(1)

    const lyricRows = rows.filter((row) => row.kind === "lyric")
    expect(lyricRows.map((row) => row.lyricIndex)).toEqual(lines.map((_, i) => i))
    expect(lyricRows.every((row) => row.section !== null && row.indent >= 1)).toBe(true)
    expect(lyricRows.find((r) => r.lyricIndex === 1)?.pill).toEqual({
      label: "ringing",
      tone: "emerald",
    })
    expect(lyricRows.find((r) => r.lyricIndex === 5)?.pill).toEqual({
      label: "heartbreak",
      tone: "rose",
    })
  })
})
