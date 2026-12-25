import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { PlayerProvider, usePlayer } from "@/components/player/PlayerProvider"

const library = vi.hoisted(() => ({ setTrackDuration: vi.fn(), trackById: () => undefined }))
vi.mock("@/lib/library", async (original) => ({
  ...(await original<typeof import("@/lib/library")>()),
  useLibrary: () => library,
}))
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: { id: "me" } }) }))
vi.mock("@/lib/covers", () => ({ useCoverUrl: () => null }))

function Length() {
  return <p>lasts {usePlayer().duration}</p>
}

function browserSays(seconds: number, event: "loadedMetadata" | "durationChange") {
  const audio = document.querySelector("audio")!
  Object.defineProperty(audio, "duration", { configurable: true, value: seconds })
  fireEvent[event](audio)
}
/** The browser knows how long the song is, or guesses it. */
const loads = (seconds: number) => browserSays(seconds, "loadedMetadata")
const corrects = (seconds: number) => browserSays(seconds, "durationChange")

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {})
  const track = { id: "1", title: "Senja", artist: "Malam", duration: 18 }
  sessionStorage.setItem("sonetopia:queue", JSON.stringify({ userId: "me", tracks: [track], currentIndex: 0 }))
  render(<PlayerProvider><Length /></PlayerProvider>)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  sessionStorage.clear()
  library.setTrackDuration.mockClear()
})

describe("the length of a song", () => {
  it("follows the browser when it corrects its first guess", () => {
    loads(41.9)
    expect(screen.getByText("lasts 41.9")).toBeTruthy()

    corrects(61.7)
    expect(screen.getByText("lasts 61.7")).toBeTruthy()
    expect(library.setTrackDuration).toHaveBeenLastCalledWith("1", 61.7)
  })

  it("does not follow every tiny step of a correction", () => {
    loads(41.9)
    for (const step of [42, 42.3, 42.6, 42.8]) corrects(step)
    expect(screen.getByText("lasts 41.9")).toBeTruthy()
    corrects(43)
    expect(screen.getByText("lasts 43")).toBeTruthy()
  })

  it("only corrects the library when it is clearly wrong", () => {
    loads(18.4)
    expect(screen.getByText("lasts 18.4")).toBeTruthy()
    expect(library.setTrackDuration).not.toHaveBeenCalled()
  })

  it("keeps what it knows while there is no length", () => {
    loads(18.4)
    corrects(NaN)
    corrects(Infinity)
    loads(Infinity)
    expect(screen.getByText("lasts 18.4")).toBeTruthy()
  })
})
