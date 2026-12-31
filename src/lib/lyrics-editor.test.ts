// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest"
import { lyricsFromText } from "@/lib/lyrics"
import {
  checkLines,
  firstUntimed,
  lineAt,
  linesFromLyrics,
  loadDraft,
  lyricsFile,
  mergeText,
  nextLine,
  parseSeconds,
  preciseTime,
  saveDraft,
  setTime,
  shiftTimes,
  textOf,
  timeParts,
  type EditorLine,
} from "@/lib/lyrics-editor"

const line = (text: string, time: number | null = null): EditorLine => ({ text, time })
const song = [line("one", 1), line("two", 5), line("", 9), line("three", 12), line("two", 20)]
const times = (lines: EditorLine[]) => lines.map((item) => item.time)

describe("linesFromLyrics", () => {
  it("keeps the times of synced lyrics, breaks included", () => {
    expect(linesFromLyrics(lyricsFromText("[00:01.00]one\n[00:04.00]\n[00:06.00]two"))).toEqual([
      line("one", 1),
      line("", 4),
      line("two", 6),
    ])
  })

  it("turns plain text into lines without a time and tidies the empty rows", () => {
    const lines = linesFromLyrics({ kind: "plain", text: "one\r\n\r\n\r\n two \n" })
    expect(lines).toEqual([line("one"), line(""), line("two")])
  })

  it("starts empty when there are no words", () => {
    expect(linesFromLyrics(null)).toEqual([])
    expect(linesFromLyrics({ kind: "instrumental" })).toEqual([])
  })
})

describe("mergeText", () => {
  it("returns the same lines when nothing changed", () => {
    expect(mergeText(song, textOf(song))).toBe(song)
    expect(mergeText(song, `${textOf(song)}\n\n`)).toBe(song)
  })

  it("keeps the time of a reworded line", () => {
    const next = mergeText(song, "one\nTWO!\n\nthree\ntwo")
    expect(next[1]).toEqual(line("TWO!", 5))
    expect(times(next)).toEqual(times(song))
  })

  it("gives a new line no time and leaves the others alone", () => {
    expect(times(mergeText(song, "one\nnew\ntwo\n\nthree\ntwo"))).toEqual([1, null, 5, 9, 12, 20])
    expect(times(mergeText(song, "new\none\ntwo\n\nthree\ntwo\nend"))).toEqual([
      null, 1, 5, 9, 12, 20, null,
    ])
  })

  it("drops only the time of a removed line", () => {
    expect(times(mergeText(song, "one\n\nthree\ntwo"))).toEqual([1, 9, 12, 20])
  })

  it("splits and joins lines without moving the start", () => {
    const base = [line("one two", 1), line("three", 5), line("four", 8)]
    expect(mergeText(base, "one\ntwo\nthree\nfour")).toEqual([
      line("one", 1), line("two"), line("three", 5), line("four", 8),
    ])
    expect(mergeText(base, "one two three\nfour")).toEqual([line("one two three", 1), line("four", 8)])
  })

  it("follows several edits in different places at once", () => {
    expect(mergeText(song, "ONE\ntwo\n\nextra\nthree\nlast")).toEqual([
      line("ONE", 1), line("two", 5), line("", 9), line("extra"), line("three", 12), line("last", 20),
    ])
  })

  it("does not move a time onto an empty row", () => {
    expect(mergeText([line("one", 1), line("two", 5)], "one\n\ntwo!")).toEqual([
      line("one", 1), line(""), line("two!", 5),
    ])
  })

  it("reads pasted .lrc text, song details and repeated stamps included", () => {
    expect(mergeText([], "[ar:Someone]\n[00:20.00][00:01.50]Chorus\n\n[00:05.00]Verse")).toEqual([
      line("Chorus", 1.5), line("Verse", 5), line("Chorus", 20),
    ])
  })

  it("keeps section names, which are not song details", () => {
    expect(mergeText([], "[Chorus]\none")).toEqual([line("[Chorus]"), line("one")])
  })

  it("stays quick when a long text is replaced as a whole", () => {
    const base = Array.from({ length: 5000 }, (_, index) => line(`old ${index}`, index))
    const next = mergeText(base, base.map((_, index) => `new ${index}`).join("\n"))
    expect(times(next)).toEqual(times(base))
  })
})

describe("times", () => {
  it("sets, clears and rounds a time, never below zero", () => {
    expect(setTime(song, 0, 1.23456)[0].time).toBe(1.23)
    expect(setTime(song, 0, -3)[0].time).toBe(0)
    expect(setTime(song, 0, null)[0].time).toBeNull()
    expect(song[0].time).toBe(1)
  })

  it("shifts every line but keeps the spacing at the start of the song", () => {
    expect(times(shiftTimes(song, 0.5))).toEqual([1.5, 5.5, 9.5, 12.5, 20.5])
    expect(times(shiftTimes(song, -3))).toEqual([0, 4, 8, 11, 19])
    expect(shiftTimes([line("one")], 1)).toEqual([line("one")])
  })

  it("moves on to the next line with words", () => {
    expect(nextLine(song, 1)).toBe(3)
    expect(nextLine(song, 4)).toBeNull()
    expect(firstUntimed([line("one", 1), line(""), line("two")])).toBe(2)
    expect(firstUntimed(song)).toBeNull()
  })

  it("finds the line being sung among lines without a time", () => {
    const lines = [line("one", 1), line("two"), line("three", 5)]
    expect([0, 1, 4, 5, 99].map((at) => lineAt(lines, at))).toEqual([-1, 0, 0, 2, 2])
  })

  it("shows hundredths", () => {
    expect([0, 5.3, 65.05, 59.999].map(preciseTime)).toEqual(["0:00.00", "0:05.30", "1:05.05", "1:00.00"])
  })
})

describe("saving", () => {
  it("knows what can be saved", () => {
    expect(checkLines([])).toEqual({ kind: "empty" })
    expect(checkLines([line("", 3)])).toEqual({ kind: "empty" })
    expect(checkLines([line("one"), line("two")])).toEqual({ kind: "plain" })
    expect(checkLines([line("one", 1), line(""), line("two", 3)])).toEqual({ kind: "synced" })
    expect(checkLines([line("one", 1), line("two"), line("three")])).toEqual({
      kind: "partial", missing: 2, line: 1,
    })
    expect(checkLines([line("one", 5), line("two", 3)])).toEqual({ kind: "order", line: 1 })
  })

  it("writes a file the player reads back the same", async () => {
    const file = lyricsFile(song)
    expect(file.name).toBe("lyrics.lrc")
    expect(linesFromLyrics(lyricsFromText(await file.text()))).toEqual(song)

    const plain = lyricsFile([line("one"), line(""), line("two")])
    expect(plain.name).toBe("lyrics.txt")
    expect(await plain.text()).toBe("one\n\ntwo")
  })
})

describe("parseSeconds", () => {
  it.each([["0.5", 0.5], [" 1,25 ", 1.25], ["2", 2], [".1", 0.1], ["3.", 3], ["0.255", 0.26]])(
    "reads “%s”",
    (text, seconds) => expect(parseSeconds(text)).toBe(seconds)
  )

  it.each(["", " ", ".", "-1", "abc", "1.2.3", "1e3", "1:05"])("refuses “%s”", (text) =>
    expect(parseSeconds(text)).toBeNull()
  )
})

it("splits a time the way it is shown", () => {
  expect(timeParts(65.3)).toEqual({ minutes: 1, seconds: 5, hundredths: 30 })
  expect(timeParts(59.99)).toEqual({ minutes: 0, seconds: 59, hundredths: 99 })
  expect(timeParts(0)).toEqual({ minutes: 0, seconds: 0, hundredths: 0 })
})

describe("drafts", () => {
  beforeEach(() => localStorage.clear())

  it("keeps a draft per song until it is removed", () => {
    saveDraft("a", song)
    saveDraft("b", [line("other")])
    expect(loadDraft("a")).toEqual(song)
    saveDraft("a", null)
    expect(loadDraft("a")).toBeNull()
    expect(loadDraft("b")).toEqual([line("other")])
  })

  it("forgets the oldest ones first", () => {
    const now = vi.spyOn(Date, "now")
    for (let index = 0; index < 25; index += 1) {
      now.mockReturnValue(index)
      saveDraft(`song-${index}`, song)
    }
    now.mockRestore()
    expect(loadDraft("song-4")).toBeNull()
    expect(loadDraft("song-5")).toEqual(song)
  })
})
