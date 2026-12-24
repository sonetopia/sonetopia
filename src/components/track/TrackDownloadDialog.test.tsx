import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { TrackDownloadDialog } from "@/components/track/TrackDownloadDialog"
import type { Track } from "@/lib/library"

const api = vi.hoisted(() => ({ mimeType: "audio/mp4" }))
const saveBlob = vi.hoisted(() => vi.fn())

vi.mock("@/api/audio", () => ({
  getAudio: () =>
    Promise.resolve({ signedUrl: "/media?id=1", mimeType: api.mimeType, fileSize: 2_938_364, duration: 182 }),
  getAudioCover: vi.fn(),
  getAudioLyricsFile: vi.fn(),
  mediaUrl: (url: string) => `https://api.test${url}`,
}))
vi.mock("@/lib/download", async (original) => ({
  ...(await original<typeof import("@/lib/download")>()),
  saveBlob,
}))

const track: Track = {
  id: "1",
  title: "Song",
  artist: "Artist",
  album: "",
  kind: "music",
  duration: 182,
  tags: [],
  addedAt: "2026-12-25",
}
const fetchMock = vi.fn(() => Promise.resolve(new Response("audio")))

function open(mimeType: string) {
  api.mimeType = mimeType
  render(<TrackDownloadDialog track={track} open onOpenChange={vi.fn()} />)
}

async function download() {
  fireEvent.click(screen.getByRole("button", { name: "Download" }))
  await waitFor(() => expect(saveBlob).toHaveBeenCalledOnce())
  return { url: fetchMock.mock.calls.at(0)?.at(0), name: saveBlob.mock.calls[0][1] }
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock)
  fetchMock.mockClear()
  saveBlob.mockClear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("TrackDownloadDialog", () => {
  it("downloads an M4A as MP3 unless the original is chosen", async () => {
    open("audio/mp4")
    expect(await screen.findByText("MP3 · 4.2 MB")).toBeTruthy()
    expect(await download()).toEqual({
      url: "https://api.test/media?id=1&format=mp3",
      name: "Artist - Song.mp3",
    })
  })

  it("downloads the M4A itself when it is chosen", async () => {
    open("audio/mp4")
    fireEvent.click(await screen.findByRole("tab", { name: "M4A (original)" }))
    expect(screen.getByText("M4A · 2.8 MB")).toBeTruthy()
    expect(await download()).toEqual({ url: "https://api.test/media?id=1", name: "Artist - Song.m4a" })
  })

  it.each([
    ["audio/wav", "wav"],
    ["audio/ogg", "ogg"],
    ["audio/mpeg", "mp3"],
  ])("downloads %s as it is, without a choice", async (mimeType, extension) => {
    open(mimeType)
    expect(await screen.findByText(`${extension.toUpperCase()} · 2.8 MB`)).toBeTruthy()
    expect(screen.queryByRole("tab")).toBeNull()
    expect(await download()).toEqual({
      url: "https://api.test/media?id=1",
      name: `Artist - Song.${extension}`,
    })
  })
})
