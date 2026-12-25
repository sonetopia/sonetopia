import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { EditAudioDialog } from "@/components/track/EditAudioDialog"
import type { Track } from "@/lib/library"

const updateTrack = vi.hoisted(() => vi.fn(() => Promise.resolve()))

vi.mock("@/api/audio", () => ({
  getAudio: () => Promise.resolve({ title: "Saved title", author: "Saved artist", album: null, year: 2020 }),
  getAudioCover: vi.fn(),
}))
vi.mock("@/api/auth", () => ({ getStorageUsage: vi.fn() }))
vi.mock("@/lib/library", async (original) => ({
  ...(await original<typeof import("@/lib/library")>()),
  useLibrary: () => ({ updateTrack, removeTrackCover: vi.fn(), setTrackLyricsFile: vi.fn() }),
}))

const track: Track = {
  id: "1",
  title: "Listed title",
  artist: "Saved artist",
  album: "",
  kind: "music",
  duration: 182,
  tags: [],
  addedAt: "2026-12-25",
}
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label)
const loaded = () => waitFor(() => expect(field("Artist / creator").value).toBe("Saved artist"))

afterEach(() => {
  cleanup()
  updateTrack.mockClear()
})

describe("EditAudioDialog", () => {
  it("fills in what is saved, and saves what was changed", async () => {
    const onOpenChange = vi.fn()
    render(<EditAudioDialog track={track} open onOpenChange={onOpenChange} />)
    expect(field("Title").value).toBe("Listed title")
    await loaded()
    fireEvent.change(field("Title"), { target: { value: " New title " } })
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(updateTrack).toHaveBeenCalledWith("1", {
      title: "New title",
      type: "music",
      author: "Saved artist",
      album: undefined,
      year: 2020,
      cover: undefined,
    })
  })

  it("forgets changes that were not saved when it is opened again", async () => {
    const { rerender } = render(<EditAudioDialog track={track} open onOpenChange={vi.fn()} />)
    await loaded()
    fireEvent.change(field("Artist / creator"), { target: { value: "Somebody else" } })
    rerender(<EditAudioDialog track={track} open={false} onOpenChange={vi.fn()} />)
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    rerender(<EditAudioDialog track={track} open onOpenChange={vi.fn()} />)
    await loaded()
    expect(field("Title").value).toBe("Saved title")
  })
})
