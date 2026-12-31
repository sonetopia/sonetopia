import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { OnlineImport } from "@/components/upload/OnlineImport"

const searchAudio = vi.hoisted(() => vi.fn())
vi.mock("@/api/audio", () => ({ searchAudio, fetchAudioByUrl: vi.fn() }))
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: null }) }))
vi.mock("@/lib/library", () => ({ useLibrary: () => ({ addFetchedUpload: vi.fn() }) }))
vi.mock("@/lib/playlist-imports", () => ({
  usePlaylistImports: () => ({ running: null, start: vi.fn() }),
}))

beforeEach(() => {
  vi.useFakeTimers()
  searchAudio.mockReset().mockReturnValue(new Promise(() => {}))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function type(value: string) {
  fireEvent.change(screen.getByRole("textbox"), { target: { value } })
}

describe("OnlineImport", () => {
  it("sends one search for a name that is typed with short breaks", () => {
    render(<OnlineImport />, { wrapper: MemoryRouter })

    for (const value of ["cold", "coldplay", "coldplay yellow"]) {
      type(value)
      act(() => vi.advanceTimersByTime(1000))
    }
    expect(searchAudio).not.toHaveBeenCalled()

    act(() => vi.advanceTimersByTime(200))
    expect(searchAudio).toHaveBeenCalledTimes(1)
    expect(searchAudio.mock.calls[0][0]).toMatchObject({ query: "coldplay yellow" })
  })

  it("searches at once on Enter", () => {
    render(<OnlineImport />, { wrapper: MemoryRouter })
    type("yellow")
    fireEvent.submit(screen.getByRole("textbox").closest("form")!)
    expect(searchAudio).toHaveBeenCalledTimes(1)

    act(() => vi.advanceTimersByTime(5000))
    expect(searchAudio).toHaveBeenCalledTimes(1)
  })
})
