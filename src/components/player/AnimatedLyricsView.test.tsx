import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import { AnimatedLyricsView } from "@/components/player/AnimatedLyricsView"
import type { AnimatedThemeId } from "@/lib/animated-lyrics"

vi.mock("@/components/player/PlayerProvider", () => ({
  usePlayer: () => ({
    current: { id: "1", title: "Senja", artist: "Malam", duration: 60 },
    isPlaying: false,
    position: 0,
    duration: 60,
  }),
}))
vi.mock("@/components/shared", () => ({ AudioCover: () => null }))
vi.mock("@/components/player/LyricsEditorDialog", () => ({ LyricsEditorDialog: () => null }))
vi.mock("@/components/player/LyricsPickerDialog", () => ({ LyricsPickerDialog: () => null }))
vi.mock("@/components/player/animated-lyrics/themes", () => ({
  AnimatedLyricsStage: ({ theme }: { theme: AnimatedThemeId }) => {
    if (theme === "cinematic") throw new Error("This browser cannot draw")
    return <p>{theme} works</p>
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
})
