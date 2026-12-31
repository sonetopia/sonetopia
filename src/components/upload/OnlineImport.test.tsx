import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { NotificationToast } from "@/components/ui/notification-toast"
import { OnlineImport } from "@/components/upload/OnlineImport"
import { usualImportTime } from "@/lib/import-times"

const { searchAudio, fetchAudioByUrl, addFetchedUpload } = vi.hoisted(() => ({
  searchAudio: vi.fn(),
  fetchAudioByUrl: vi.fn(),
  addFetchedUpload: vi.fn(),
}))
vi.mock("@/api/audio", () => ({ searchAudio, fetchAudioByUrl }))
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: null }) }))
vi.mock("@/lib/library", () => ({ useLibrary: () => ({ addFetchedUpload }) }))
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

  it("shows a bar that takes as long as the imports before", async () => {
    localStorage.clear()
    addFetchedUpload.mockResolvedValue("audio-1")
    fetchAudioByUrl.mockImplementation(
      () =>
        new Promise((resolve) => {
          setTimeout(() => resolve({ tempId: "t", title: "Yellow" }), 9000)
        })
    )
    render(
      <NotificationToast>
        <OnlineImport />
      </NotificationToast>,
      { wrapper: MemoryRouter }
    )
    const bar = () => document.querySelector<HTMLElement>("[data-slot=toast-progress] > div")
    const add = async (url: string) => {
      type(url)
      fireEvent.submit(screen.getByRole("textbox").closest("form")!)
      await act(() => vi.advanceTimersByTimeAsync(100))
    }

    // nothing to go by yet
    await add("https://youtu.be/one")
    expect(screen.getByText("Adding to your library…")).toBeTruthy()
    expect(bar()).toBeNull()
    await act(() => vi.advanceTimersByTimeAsync(9000))
    expect(usualImportTime()).toBe(9000)

    await add("https://youtu.be/two")
    expect(bar()?.style.animationDuration).toBe("9000ms")
    await act(() => vi.advanceTimersByTimeAsync(9000))
    expect(bar()).toBeNull()

    // a failed import says nothing about how long one takes
    fetchAudioByUrl.mockRejectedValue(new Error("No"))
    await add("https://youtu.be/three")
    expect(JSON.parse(localStorage.getItem("sonetopia:import-times")!)).toHaveLength(2)
  })
})
