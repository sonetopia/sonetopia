import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { AnimatedLyricsView } from "@/components/player/AnimatedLyricsView"
import { FloatingLyricsProvider } from "@/components/player/FloatingLyrics"
import { useAnimatedTheme } from "@/hooks/use-animated-theme"
import type { AnimatedThemeId } from "@/lib/animated-lyrics"
import type { LyricsState } from "@/lib/lyrics"

const song = { id: "1", title: "Senja", artist: "Malam", duration: 60 }
const player = vi.hoisted(() => ({
  current: undefined as object | undefined,
  isPlaying: false,
  position: 0,
  duration: 60,
  toggle: vi.fn(),
}))
const synced = {
  status: "ready",
  lyrics: { kind: "synced", lines: [{ time: 1, text: "Senja" }], plain: null },
  recordId: null,
} as LyricsState
let lyrics = synced

vi.mock("@/components/player/PlayerProvider", () => ({ usePlayer: () => player }))
vi.mock("@/hooks/use-current-lyrics", () => ({ useCurrentLyrics: () => ({ state: lyrics }) }))
vi.mock("@/components/shared", () => ({ AudioCover: () => null }))
vi.mock("@/components/player/LyricsEditorDialog", () => ({ LyricsEditorDialog: () => null }))
vi.mock("@/components/player/LyricsPickerDialog", () => ({ LyricsPickerDialog: () => null }))
vi.mock("@/components/player/animated-lyrics/themes", () => ({
  AnimatedLyricsStage: ({ theme }: { theme: AnimatedThemeId }) => <p>{theme} plays</p>,
}))

/** jsdom has no such window; the one of a frame is just as much a window of its own. */
let frame: HTMLIFrameElement
let size = { width: 480, height: 440 }
const requestWindow = vi.fn(() => {
  frame = document.createElement("iframe")
  document.body.append(frame)
  const view = frame.contentWindow as Window & typeof globalThis
  // jsdom measures nothing, so this one says what a test wants to hear
  view.ResizeObserver = class {
    private readonly report: ResizeObserverCallback
    constructor(report: ResizeObserverCallback) {
      this.report = report
    }
    observe(element: Element) {
      Object.defineProperties(element, {
        clientWidth: { value: size.width },
        clientHeight: { value: size.height },
      })
      this.report([], this)
    }
    unobserve() {}
    disconnect() {}
  }
  view.close = () => {
    view.dispatchEvent(new Event("pagehide"))
    frame.remove()
  }
  return Promise.resolve(view)
})
const inWindow = () => within(frame.contentDocument!.body)

function View() {
  const [theme, setTheme] = useAnimatedTheme()
  return (
    <>
      <AnimatedLyricsView state={lyrics} retry={() => {}} theme={theme} setTheme={setTheme} />
      <button onClick={() => setTheme("vinyl")}>Vinyl</button>
    </>
  )
}
const app = (page = <View />) => <FloatingLyricsProvider>{page}</FloatingLyricsProvider>
const button = () => screen.queryByRole("button", { name: "Floating window" })
const open = async () => {
  await act(async () => fireEvent.click(button()!))
  await waitFor(() => expect(frame.contentDocument!.body.textContent).not.toBe(""))
}

beforeEach(() => {
  size = { width: 480, height: 440 }
  player.current = song
  lyrics = synced
  vi.stubGlobal("documentPictureInPicture", { requestWindow })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  document.head.replaceChildren()
})

describe("floating lyrics", () => {
  it("has no button in a browser that cannot do it", () => {
    vi.stubGlobal("documentPictureInPicture", undefined)
    render(app())
    expect(button()).toBeNull()
  })

  it("only opens on a click, and moves the lyrics there and back", async () => {
    document.head.innerHTML = "<style>.stage { color: red }</style>"
    render(app())
    expect(requestWindow).not.toHaveBeenCalled()
    expect(screen.getByText("winning-son plays")).toBeTruthy()

    await open()
    expect(inWindow().getByText("winning-son plays")).toBeTruthy()
    expect(frame.contentDocument!.head.querySelector("style")?.textContent).toContain(".stage")
    // drawn once, not twice
    expect(screen.queryByText("winning-son plays")).toBeNull()
    expect(screen.getByText("Playing in the floating window")).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: "Bring it back" }))
    expect(frame.isConnected).toBe(false)
    expect(screen.getByText("winning-son plays")).toBeTruthy()
  })

  it("follows the theme, controls the player, and stays while the page changes", async () => {
    const { rerender } = render(app())
    await open()
    fireEvent.click(screen.getByText("Vinyl"))
    expect(inWindow().getByText("vinyl plays")).toBeTruthy()

    rerender(app(<p>Library</p>))
    expect(inWindow().getByText("vinyl plays")).toBeTruthy()
    fireEvent.click(inWindow().getByRole("button", { name: "Play" }))
    expect(player.toggle).toHaveBeenCalledTimes(1)
  })

  it("shows a theme smaller in a window that is too small for it", async () => {
    render(app())
    await open()
    const zoom = () => inWindow().getByText(/plays$/).parentElement!.style.zoom
    expect(zoom()).toBe("1")
    fireEvent.click(screen.getByRole("button", { name: "Bring it back" }))

    size = { width: 480, height: 220 }
    await open()
    expect(zoom()).toBe("0.5")
  })

  it("knows when the window was closed by its own button", async () => {
    render(app())
    await open()
    act(() => frame.contentWindow!.close())
    expect(screen.queryByText("Playing in the floating window")).toBeNull()
  })

  it("names the song when there is nothing to animate, and closes when there is no song", async () => {
    lyrics = { status: "ready", lyrics: { kind: "instrumental" }, recordId: null } as LyricsState
    const { rerender } = render(app())
    await open()
    expect(inWindow().getByText("Senja")).toBeTruthy()
    expect(inWindow().getByText("No synced lyrics")).toBeTruthy()

    player.current = undefined
    rerender(app(<p>Library</p>))
    expect(frame.isConnected).toBe(false)
  })
})
