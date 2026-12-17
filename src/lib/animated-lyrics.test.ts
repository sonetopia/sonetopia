import { describe, expect, it } from "vitest"
import {
  buildCodeDocument,
  codeRowForLine,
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
    // The 4-second silence (line 3) is too short to show as a pause, so it has no row.
    expect(lyricRows.map((row) => row.lyricIndex)).toEqual([0, 1, 2, 4, 5, 6, 7, 8])
    expect(text).not.toContain("await pause(4);")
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

  it("never leaves unreachable code: only a section's last statement may `return`", () => {
    const lines = Array.from({ length: 40 }, (_, i) => ({
      time: i * 3,
      text: ["Do you remember?", "Can it be one night", "Give me reasons", "I miss you?"][i % 4] + ` ${i}`,
    }))
    const rows = buildCodeDocument(lines, { title: "Song", artist: "Band", duration: 150 })
    const bySection = new Map<string, string[]>()
    for (const row of rows) {
      if (row.kind !== "lyric" || row.indent !== 1) continue
      const list = bySection.get(row.section ?? "") ?? []
      list.push(render(row.tokens))
      bySection.set(row.section ?? "", list)
    }
    for (const statements of bySection.values()) {
      const early = statements.slice(0, -1).filter((s) => /^return\b/.test(s))
      expect(early).toEqual([])
    }
  })

  it("names the parts of a song from how they repeat, not just from pauses", () => {
    const chorus = ["hold me close", "never let go"]
    const at = (time: number, texts: string[]) =>
      texts.map((text, i) => ({ time: time + i * 3, text }))
    // Every part is separated by an instrumental gap, like a real synced lyric file.
    const gap = (time: number) => ({ time, text: "" })
    const lines = [
      ...at(0, ["first verse one", "first verse two", "first verse three"]),
      gap(10),
      ...at(12, ["so close now", "almost there"]), // short build-up
      gap(18),
      ...at(20, chorus),
      gap(27),
      ...at(30, ["second verse one", "second verse two", "second verse three"]),
      gap(40),
      ...at(42, chorus),
      gap(49),
      ...at(52, ["something new here", "a different tune"]), // one-off, late
      gap(58),
      ...at(60, chorus),
    ]
    const names = splitLyricSections(lines).map((s) => s.name)
    expect(names).toEqual(["verse1", "prechorus", "chorus", "verse2", "chorus2", "bridge", "chorus3"])
  })

  it("does not call a part a chorus just because it repeats itself", () => {
    const lines = [
      { time: 0, text: "run run run" },
      { time: 3, text: "run run run" },
      { time: 6, text: "run run run" },
      { time: 9, text: "somewhere else" },
    ]
    expect(splitLyricSections(lines).map((s) => s.name)).toEqual(["verse1"])
  })

  it("cuts a very long stretch of singing at its biggest pause", () => {
    const lines = Array.from({ length: 14 }, (_, i) => ({
      time: i * 3 + (i >= 7 ? 6 : 0),
      text: `line number ${i} unique`,
    }))
    expect(splitLyricSections(lines).map((s) => s.name)).toEqual(["verse1", "verse2"])
  })

  it("shows a pause only for a real gap, and keeps the cursor on the last line otherwise", () => {
    const lines = [
      { time: 0, text: "first line" },
      { time: 3, text: "" }, // 2s of silence: hidden
      { time: 5, text: "second line" },
      { time: 8, text: "" }, // 7s of silence: shown
      { time: 15, text: "third line" },
    ]
    const rows = buildCodeDocument(lines, { title: "Song", artist: "Band", duration: 20 })
    const text = rows.map((row) => render(row.tokens))
    expect(text).not.toContain("await pause(2);")
    expect(text).toContain("await pause(7);")

    // The hidden silence has no row: the cursor stays on "first line", already fully typed.
    const first = rows.findIndex((row) => row.lyricIndex === 0)
    expect(codeRowForLine(rows, 1)).toEqual({ row: first, own: false })
    expect(codeRowForLine(rows, 0)).toEqual({ row: first, own: true })
    expect(codeRowForLine(rows, -1)).toEqual({ row: -1, own: false })
  })

  it("does not leave a part of one single line on its own", () => {
    const lines = [
      { time: 0, text: "one" },
      { time: 3, text: "two" },
      { time: 6, text: "three" },
      { time: 9, text: "" },
      { time: 12, text: "lonely line" },
      { time: 15, text: "" },
      { time: 18, text: "four" },
      { time: 21, text: "five" },
    ]
    const sections = splitLyricSections(lines)
    expect(sections.every((s) => s.indices.filter((i) => lines[i].text).length > 1)).toBe(true)
    expect(sections.flatMap((s) => s.indices)).toEqual(lines.map((_, i) => i))
  })

  it("never writes an `else` without an `if`, or a dangling `&&` / `??` at the start", () => {
    const code = (texts: string[]) => {
      const lines = texts.map((text, i) => ({ time: i * 3, text }))
      return buildCodeDocument(lines, { title: "Song", artist: "Band", duration: 60 })
        .filter((row) => row.kind === "lyric")
        .map((row) => render(row.tokens))
    }
    // "But" continues the line above as `??`, and the semicolon moves to the end.
    const joined = code(["You walked past me", "But I wasn't there"])
    expect(joined).toHaveLength(2)
    expect(joined[0]).not.toMatch(/;$/)
    expect(joined[1]).toMatch(/^\?\? .*;$/)
    expect(joined.join("\n")).not.toMatch(/\belse\b/)
    // With nothing above to continue, it is just a statement.
    expect(code(["But I wasn't there"])[0]).not.toMatch(/^(\?\?|&&|\|\|)/)
    expect(code(["(ooh)", "And you know"])[1]).not.toMatch(/^(\?\?|&&|\|\|)/)
    // An `if (...) return;` above is left alone.
    const guarded = code(["If you stay here", "And I know"])
    expect(guarded[0]).toMatch(/^if \(.*\) return;$/)
    expect(guarded[1]).not.toMatch(/^&&/)
  })
})
