import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LyricsEditorDialog } from "@/components/player/LyricsEditorDialog"
import type { Track } from "@/lib/library"
import type { Lyrics } from "@/lib/lyrics"
import { loadDraft, saveDraft } from "@/lib/lyrics-editor"

const player = { isPlaying: false, toggle: vi.fn() }
const setTrackLyricsFile = vi.fn<(id: string, file: File) => Promise<void>>()
const getLyrics = vi.fn()

vi.mock("@/components/player/PlayerProvider", () => ({ usePlayer: () => player }))
vi.mock("@/api/audio", () => ({
  getAudio: () => Promise.resolve({ signedUrl: "https://example.test/song.mp3" }),
  mediaUrl: (url: string) => url,
}))
vi.mock("@/lib/library", async (original) => ({
  ...(await original<object>()),
  useLibrary: () => ({ setTrackLyricsFile }),
}))
vi.mock("@/lib/lyrics", async (original) => ({
  ...(await original<object>()),
  getLyrics: (track: Track) => getLyrics(track),
}))

const track = { id: "song", title: "Song", artist: "Artist", duration: 60 } as Track
const plain: Lyrics = { kind: "plain", text: "one\ntwo\n\nthree" }
const synced: Lyrics = {
  kind: "synced",
  plain: null,
  lines: [
    { time: 1, text: "one" },
    { time: 5, text: "two" },
  ],
}

// jsdom has no audio, so these stand in for it
let now = 0
let paused = true
const media = HTMLMediaElement.prototype

const setNow = (seconds: number) =>
  act(() => {
    now = seconds
  })

async function open(lyrics: Lyrics | null, song = track) {
  getLyrics.mockResolvedValue({ lyrics, recordId: null, matched: false })
  const onOpenChange = vi.fn()
  const view = render(<LyricsEditorDialog open onOpenChange={onOpenChange} track={song} />)
  await screen.findByRole("tab", { name: "Text" })
  return { ...view, onOpenChange }
}

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name })
const markButton = () => button(/^This line starts now/)
const press = (name: string | RegExp) => fireEvent.click(button(name))
/** A line in the list; the mark button names the next one too. */
const row = (words: string) =>
  screen.getByText(words, { selector: "li span" }).closest("button") as HTMLButtonElement
const rowTimes = () =>
  screen.getAllByRole("listitem").map((item) => item.querySelector("span")?.textContent)
const savedText = () => setTrackLyricsFile.mock.calls[0][1].text()

beforeEach(() => {
  now = 0
  paused = true
  player.isPlaying = false
  localStorage.clear()
  vi.clearAllMocks()
  setTrackLyricsFile.mockResolvedValue()
  vi.spyOn(media, "currentTime", "get").mockImplementation(() => now)
  vi.spyOn(media, "currentTime", "set").mockImplementation((seconds) => {
    now = seconds
  })
  vi.spyOn(media, "paused", "get").mockImplementation(() => paused)
  vi.spyOn(media, "load").mockImplementation(() => {})
  vi.spyOn(media, "play").mockImplementation(function (this: HTMLMediaElement) {
    paused = false
    this.dispatchEvent(new Event("play"))
    return Promise.resolve()
  })
  vi.spyOn(media, "pause").mockImplementation(function (this: HTMLMediaElement) {
    paused = true
    this.dispatchEvent(new Event("pause"))
  })
  Element.prototype.scrollTo = vi.fn() as typeof Element.prototype.scrollTo
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe("LyricsEditorDialog", () => {
  it("times plain lyrics while the song plays and saves them as a synced file", async () => {
    const { onOpenChange } = await open(plain)
    expect(button("Press play, then mark each line").getAttribute("aria-disabled")).toBe("true")
    expect(button("Save").disabled).toBe(true)

    press("Play")
    await waitFor(() => expect(markButton().textContent).toContain("one"))
    setNow(1.234)
    fireEvent.pointerDown(markButton())
    expect(markButton().textContent).toContain("two")
    // a click follows every press of a pointer; it must not count twice
    fireEvent.click(markButton(), { detail: 1 })
    expect(screen.getByRole("status").textContent).toContain("2 lines still need a time")

    setNow(4)
    fireEvent.keyDown(document.body, { key: " " })
    fireEvent.keyDown(document.body, { key: " ", repeat: true })
    // the break is skipped
    expect(markButton().textContent).toContain("three")
    setNow(9)
    fireEvent.keyDown(markButton(), { key: "Enter" })
    expect(rowTimes()).toEqual(["0:01.23", "0:04.00", "--:--", "0:09.00"])

    press("Save")
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(setTrackLyricsFile.mock.calls[0][1].name).toBe("lyrics.lrc")
    expect(await savedText()).toBe("[00:01.23]one\n[00:04.00]two\n[00:09.00]three")
    expect(loadDraft("song")).toBeNull()
  })

  it("opens ready to play or to write, not on the close button", async () => {
    const view = await open(plain)
    await waitFor(() => expect(document.activeElement).toBe(button("Play")))
    view.unmount()
    await open(null, { ...track, id: "other" })
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("textbox")))
  })

  it("stops the player before it plays the song itself", async () => {
    player.isPlaying = true
    await open(synced)
    expect(player.toggle).not.toHaveBeenCalled()
    press("Play")
    expect(player.toggle).toHaveBeenCalledOnce()
  })

  it("jumps with the arrow keys while something in the dialog has the focus", async () => {
    await open(synced)
    setNow(10)
    fireEvent.keyDown(button("Play"), { key: "ArrowRight" })
    expect(now).toBe(12)
    fireEvent.keyDown(row("two"), { key: "ArrowLeft" })
    expect(now).toBe(10)
  })

  it("corrects one line, moves all of them, and undoes both", async () => {
    await open(synced)
    fireEvent.click(row("two"))
    expect(now).toBe(5)
    press("Move this line earlier")
    expect(rowTimes()).toEqual(["0:01.00", "0:04.90"])
    press("Move all lines later")
    expect(rowTimes()).toEqual(["0:01.50", "0:05.40"])
    press("Undo")
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true })
    expect(rowTimes()).toEqual(["0:01.00", "0:05.00"])
    expect(button("Save").disabled).toBe(true)
  })

  it("moves by the amount that is filled in", async () => {
    await open(synced)
    fireEvent.click(row("two"))
    const amount = screen.getByRole("textbox", { name: "Move this line by seconds" })
    fireEvent.change(amount, { target: { value: "1,25" } })
    press("Move this line later")
    expect(rowTimes()).toEqual(["0:01.00", "0:06.25"])

    // it stays for the next line
    fireEvent.click(row("one"))
    press("Move this line later")
    expect(rowTimes()).toEqual(["0:02.25", "0:06.25"])

    fireEvent.change(screen.getByRole("textbox", { name: "Move this line by seconds" }), {
      target: { value: "a" },
    })
    expect(button("Move this line later").disabled).toBe(true)
    expect(button("Move all lines later").disabled).toBe(false)
  })

  describe("the time of a line", () => {
    const list = (part: string) => screen.getByLabelText(part)
    const isOpen = (part: string) => list(part).getAttribute("aria-expanded") === "true"
    // straight from the list: looking for a role among this many options is slow
    const options = (part: string) => [
      ...document
        .getElementById(list(part).getAttribute("aria-controls")!)!
        .querySelectorAll<HTMLElement>("[role=option]"),
    ]
    const show = async (part: string) => {
      fireEvent.click(list(part))
      await waitFor(() => expect(options(part).length).toBeGreaterThan(0))
      return options(part).map((option) => option.textContent)
    }
    const pick = async (part: string, index: number) => {
      const item = options(part)[index]
      // a click only counts when it started on the item
      fireEvent.pointerDown(item)
      fireEvent.click(item, { detail: 1 })
      await waitFor(() => expect(isOpen(part)).toBe(false))
    }
    const openAt = (time: number | null) => {
      saveDraft("song", [{ text: "one", time: 1 }, { text: "two", time }])
      return open(synced, { ...track, duration: 125 })
    }

    it("can be picked for a line without one", async () => {
      await openAt(null)
      expect(list("Minutes").textContent).toContain("--")
      expect(await show("Minutes")).toEqual(["0", "1", "2"])
      await pick("Minutes", 1)
      expect(rowTimes()).toEqual(["0:01.00", "1:00.00"])
      expect(await show("Seconds")).toHaveLength(60)
      await pick("Seconds", 58)
      expect(rowTimes()).toEqual(["0:01.00", "1:58.00"])
    })

    it("can be picked to the hundredth", async () => {
      await openAt(5)
      fireEvent.click(row("two"))
      expect(await show("Hundredths of a second")).toHaveLength(100)
      await pick("Hundredths of a second", 25)
      expect(rowTimes()).toEqual(["0:01.00", "0:05.25"])
    })

    it("stays inside the song, and leaves the keys to the open list", async () => {
      await openAt(118.25)
      fireEvent.click(row("two"))
      await show("Minutes")
      // 2:58 is past the end
      await pick("Minutes", 2)
      expect(rowTimes()).toEqual(["0:01.00", "2:05.00"])
      expect(await show("Seconds")).toEqual(["00", "01", "02", "03", "04", "05"])

      // Space chooses here, it does not mark the line
      setNow(10)
      fireEvent.keyDown(options("Seconds")[3], { key: " " })
      expect(rowTimes()).toEqual(["0:01.00", "2:03.00"])
      await waitFor(() => expect(isOpen("Seconds")).toBe(false))

      // the arrow keys still jump while a closed one has the focus
      fireEvent.keyDown(list("Seconds"), { key: "ArrowRight" })
      expect(now).toBe(12)
    })
  })

  it("does not save lines in the wrong order, and shows which one it is", async () => {
    await open(synced)
    fireEvent.click(row("two"))
    setNow(0.5)
    fireEvent.pointerDown(markButton())
    expect(screen.getByRole("status").textContent).toContain("“two” starts before the line above it")
    expect(button("Save").disabled).toBe(true)
    press("Show")
    expect(row("two").getAttribute("aria-pressed")).toBe("true")
  })

  it("keeps the times when the words are corrected, and leaves keys to the text field", async () => {
    await open(synced)
    fireEvent.click(screen.getByRole("tab", { name: "Text" }))
    const field = screen.getByRole("textbox", { name: "Lyrics" })
    fireEvent.change(field, { target: { value: "one\nTwo!\nthree" } })
    fireEvent.keyDown(field, { key: "k" })
    expect(paused).toBe(true)
    expect(screen.getByRole("status").textContent).toContain("1 line still needs a time")

    press("Show")
    expect(rowTimes()).toEqual(["0:01.00", "0:05.00", "--:--"])
    expect(row("three").getAttribute("aria-pressed")).toBe("true")
    // the song goes there too, a line early
    expect(now).toBe(5)
  })

  it("starts with an empty text field for a song without lyrics and can save plain text", async () => {
    await open(null)
    fireEvent.change(screen.getByRole("textbox", { name: "Lyrics" }), { target: { value: "one\n\ntwo\n" } })
    expect(screen.getByRole("status").textContent).toContain("do not follow the music")
    press("Save")
    await waitFor(() => expect(setTrackLyricsFile).toHaveBeenCalled())
    expect(setTrackLyricsFile.mock.calls[0][1].name).toBe("lyrics.txt")
    expect(await savedText()).toBe("one\n\ntwo")
  })

  it("goes on from a draft, and can start over", async () => {
    saveDraft("song", [{ text: "one", time: 1 }, { text: "two", time: 5 }, { text: "new", time: null }])
    await open(synced)
    expect(rowTimes()).toHaveLength(3)
    // near where the work stopped, not at the start of the song
    await waitFor(() => expect(now).toBe(5))
    press("Start over")
    expect(rowTimes()).toHaveLength(2)
    expect(loadDraft("song")).toBeNull()
  })

  it("keeps the work and the dialog when saving fails", async () => {
    setTrackLyricsFile.mockRejectedValue(new Error("Storage is full"))
    const { onOpenChange } = await open(synced)
    press("Move all lines later")
    press("Save")
    await waitFor(() => expect(button("Save").disabled).toBe(false))
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(loadDraft("song")?.[0].time).toBe(1.5)
  })

  it("goes on at the same spot when the link to the audio has expired, and says so if it cannot", async () => {
    await open(synced)
    press("Play")
    setNow(30)
    const song = vi.mocked(media.play).mock.contexts[0] as HTMLMediaElement
    Object.defineProperty(song, "error", { value: { code: 2 } })
    vi.mocked(media.play).mockClear()
    act(() => void song.dispatchEvent(new Event("error")))
    await waitFor(() => expect(media.play).toHaveBeenCalled())
    expect(now).toBe(30)
    expect(screen.queryByRole("alert")).toBeNull()

    // the new link does not work either
    act(() => void song.dispatchEvent(new Event("error")))
    expect((await screen.findByRole("alert")).textContent).toContain("Could not load the song")
  })

  it("does not offer an empty start when that could replace the person's own file", async () => {
    getLyrics.mockRejectedValue(new Error("offline"))
    const own = render(
      <LyricsEditorDialog open onOpenChange={() => {}} track={{ ...track, hasLyricsFile: true }} />
    )
    await screen.findByRole("button", { name: "Try again" })
    expect(screen.queryByRole("button", { name: "Start empty" })).toBeNull()
    own.unmount()

    render(<LyricsEditorDialog open onOpenChange={() => {}} track={track} />)
    fireEvent.click(await screen.findByRole("button", { name: "Start empty" }))
    expect(screen.getByRole("textbox", { name: "Lyrics" })).toBeTruthy()
  })
})
