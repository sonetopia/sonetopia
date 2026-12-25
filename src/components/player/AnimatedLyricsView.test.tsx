import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { AnimatedLyricsView } from "@/components/player/AnimatedLyricsView"
import type { AnimatedThemeId } from "@/lib/animated-lyrics"

const player = vi.hoisted(() => ({
  current: { id: "1", title: "Senja", artist: "Malam", duration: 60 },
  isPlaying: false,
  position: 0,
  duration: 60,
}))
vi.mock("@/components/player/PlayerProvider", () => ({ usePlayer: () => player }))
vi.mock("@/components/shared", () => ({ AudioCover: () => null }))
vi.mock("@/components/player/LyricsEditorDialog", () => ({ LyricsEditorDialog: () => null }))
vi.mock("@/components/player/LyricsPickerDialog", () => ({ LyricsPickerDialog: () => null }))
vi.mock("@/components/player/animated-lyrics/themes", () => ({
  AnimatedLyricsStage: ({ theme, duration }: { theme: AnimatedThemeId; duration: number }) => {
    if (theme === "cinematic") throw new Error("This browser cannot draw")
    return (
      <>
        <p>{theme} works</p>
        <p>lasts {duration}</p>
      </>
    )
  },
}))

const view = (theme: AnimatedThemeId) => (
  <AnimatedLyricsView
    state={{
      status: "ready",
      lyrics: { kind: "synced", lines: [{ time: 1, text: "Senja" }], plain: null },
      recordId: null,
    } as never}
    retry={() => {}}
    theme={theme}
    setTheme={() => {}}
  />
)

afterEach(() => {
  player.duration = 60
  cleanup()
  vi.restoreAllMocks()
})

describe("AnimatedLyricsView", () => {
  it("keeps the player and the theme menu when a theme cannot be drawn", () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const { rerender } = render(view("cinematic"))
    expect(screen.getByText("This theme does not work on this device.")).toBeTruthy()
    expect(screen.getByLabelText("Choose animated lyrics theme")).toBeTruthy()

    rerender(view("code"))
    expect(screen.getByText("code works")).toBeTruthy()
  })

  it("marks the themes that ask a lot of a device", async () => {
    render(view("code"))
    fireEvent.click(screen.getByLabelText("Choose animated lyrics theme"))
    const items = await screen.findAllByRole("menuitemradio")
    const marked = items.filter((item) => within(item).queryByText("Experimental"))
    expect(marked.map((item) => item.textContent)).toEqual(["Cinematic CodeExperimental", "FusionExperimental"])
  })

  it("tells the theme how long the player says the song is", () => {
    player.duration = 59.4
    const { rerender } = render(view("code"))
    expect(screen.getByText("lasts 59.4")).toBeTruthy()

    // nothing has been loaded yet: what the library says is better than nothing
    player.duration = 0
    rerender(view("code"))
    expect(screen.getByText("lasts 60")).toBeTruthy()
  })
})
