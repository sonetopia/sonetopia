import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ShareButton } from "@/components/player/ShareButton"
import type { Lyrics, LyricsState } from "@/lib/lyrics"

const player = {
  current: { id: "1", title: "Song", artist: "Artist", duration: 60 },
  isPlaying: true,
  position: 6,
  duration: 60,
  toggle: vi.fn(),
}

const auth = vi.hoisted(() => ({ user: { isAdmin: true } }))
vi.mock("@/lib/auth", () => ({ useAuth: () => auth }))
vi.mock("@/components/player/PlayerProvider", () => ({ usePlayer: () => player }))
vi.mock("@/components/player/ShareLyricsDialog", () => ({
  ShareLyricsDialog: ({ job }: { job: { playing: number } | null }) =>
    job ? <p>image from line {job.playing}</p> : null,
}))
vi.mock("@/components/player/ExportVideoDialog", () => ({
  ExportVideoDialog: ({ job }: { job: { theme: string } | null }) =>
    job ? <p>video in {job.theme}</p> : null,
}))
vi.mock("@/components/player/LyricsPickerDialog", () => ({
  LyricsPickerDialog: ({ open }: { open: boolean }) => (open ? <p>lyrics picker</p> : null),
}))

const synced: Lyrics = {
  kind: "synced",
  plain: null,
  lines: [
    { time: 1, text: "one" },
    { time: 5, text: "two" },
  ],
}
const plain: Lyrics = { kind: "plain", text: "one\ntwo" }
const ready = (lyrics: Lyrics | null): LyricsState => ({ status: "ready", lyrics, recordId: null })

function press(lyricsState: LyricsState, iconOnly = false) {
  const spies = { onRetry: vi.fn(), onMenuOpen: vi.fn() }
  render(<ShareButton lyricsState={lyricsState} theme="code" iconOnly={iconOnly} {...spies} />)
  fireEvent.click(screen.getByRole("button", { name: "Share" }))
  return spies
}

const IMAGE = /^Lyrics image/
const VIDEO = /^Lyrics video/
const item = (name: string | RegExp) => screen.findByRole("menuitem", { name })
const isDisabled = async (name: RegExp) =>
  (await item(name)).getAttribute("aria-disabled") === "true"

beforeEach(() => {
  player.toggle.mockClear()
  auth.user.isAdmin = true
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe("ShareButton", () => {
  it.each([
    ["with a label", false],
    ["as an icon", true],
  ])("asks for the lyrics and offers both kinds, %s", async (_, iconOnly) => {
    const { onMenuOpen } = press(ready(synced), iconOnly)
    expect(onMenuOpen).toHaveBeenCalledOnce()
    expect(await isDisabled(IMAGE)).toBe(false)
    expect(await isDisabled(VIDEO)).toBe(false)
  })

  it("makes the image from the line being sung, and lets the song play on", async () => {
    press(ready(synced))
    fireEvent.click(await item(IMAGE))
    expect(await screen.findByText("image from line 1")).toBeTruthy()
    expect(player.toggle).not.toHaveBeenCalled()
  })

  it("makes the video in the chosen theme, and pauses the song", async () => {
    press(ready(synced))
    expect((await item(VIDEO)).textContent).toContain("Theme: Code")
    fireEvent.click(await item(VIDEO))
    expect(await screen.findByText("video in code")).toBeTruthy()
    expect(player.toggle).toHaveBeenCalledOnce()
  })

  it("still offers the image when a video is not possible", async () => {
    press(ready(plain))
    expect(await screen.findByText("A video needs synced lyrics")).toBeTruthy()
    expect(await isDisabled(VIDEO)).toBe(true)
    expect(await item("Search synced lyrics")).toBeTruthy()
    fireEvent.click(await item(IMAGE))
    expect(await screen.findByText("image from line -1")).toBeTruthy()
  })

  it.each([
    ["No lyrics for this song", ready(null)],
    ["This track is instrumental", ready({ kind: "instrumental" })],
  ])("stays and explains itself: %s", async (note, state) => {
    press(state)
    expect(await screen.findByText(note)).toBeTruthy()
    expect(await isDisabled(IMAGE)).toBe(true)
    expect(await isDisabled(VIDEO)).toBe(true)
    fireEvent.click(await item("Search lyrics"))
    expect(await screen.findByText("lyrics picker")).toBeTruthy()
  })

  it.each([
    ["synced", synced],
    ["plain", plain],
  ])("offers only the image to someone who may not export, with %s lyrics", async (_, lyrics) => {
    vi.stubEnv("VITE_VIDEO_EXPORT", "admin")
    auth.user.isAdmin = false
    press(ready(lyrics))
    expect(await isDisabled(IMAGE)).toBe(false)
    // nor anything that is only of use to a video
    expect(screen.getAllByRole("menuitem")).toHaveLength(1)
    expect(screen.queryByText("A video needs synced lyrics")).toBeNull()
  })

  it("offers the video to all when the setting says so", async () => {
    vi.stubEnv("VITE_VIDEO_EXPORT", "everyone")
    auth.user.isAdmin = false
    press(ready(synced))
    expect(await isDisabled(VIDEO)).toBe(false)
  })

  it("can load the lyrics again after an error", async () => {
    const { onRetry } = press({ status: "error", retryAt: null })
    fireEvent.click(await item("Try again"))
    expect(onRetry).toHaveBeenCalledOnce()
  })
})
