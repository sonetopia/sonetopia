import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { PlaylistPreview, PlaylistSong } from "@/api/playlist-imports"
import { PlaylistImportDialog } from "@/components/playlist/PlaylistImportDialog"
import type { StorageUsage } from "@/lib/storage"

afterEach(cleanup)

const MB = 1024 * 1024
const song = (title: string, megabytes: number): PlaylistSong => ({
  title,
  author: "Artist",
  duration: 200,
  url: null,
  estimatedBytes: megabytes * MB,
  inLibrary: megabytes === 0,
})

function openDialog(songs: PlaylistSong[], leftMegabytes: number, maxSongs = 50) {
  const onImport = vi.fn<(songs: PlaylistSong[]) => Promise<void>>().mockResolvedValue()
  const preview: PlaylistPreview = {
    source: "SPOTIFY",
    title: "Road trip",
    songs,
    truncated: false,
    maxSongs,
  }
  const usage = { unlimited: false, remainingBytes: leftMegabytes * MB } as StorageUsage
  render(<PlaylistImportDialog preview={preview} usage={usage} onClose={vi.fn()} onImport={onImport} />)
  return onImport
}

const button = () => screen.getByRole<HTMLButtonElement>("button", { name: /^Import/ })

describe("PlaylistImportDialog", () => {
  it("starts with what fits and imports just that", async () => {
    const onImport = openDialog([song("One", 4), song("Two", 9), song("Three", 3), song("Owned", 0)], 8)
    expect(screen.getByText("About 7.0 MB of 8.0 MB left")).toBeTruthy()

    fireEvent.click(button())
    await waitFor(() => expect(onImport).toHaveBeenCalledOnce())
    expect(onImport.mock.calls[0][0].map((item) => item.title)).toEqual(["One", "Three", "Owned"])
  })

  it("does not import more than fits, until something is unticked", () => {
    openDialog([song("One", 4), song("Two", 6)], 8)
    fireEvent.click(screen.getByText("Two"))
    expect(screen.getByText("About 2.0 MB too much")).toBeTruthy()
    expect(button().disabled).toBe(true)

    fireEvent.click(screen.getByText("One"))
    expect(button().disabled).toBe(false)
    expect(button().textContent).toBe("Import 1 song")
  })

  it("keeps to the number of songs of one import", () => {
    openDialog([song("One", 1), song("Two", 1)], 8, 1)
    fireEvent.click(screen.getByText("Two"))
    expect(screen.getByText("Pick up to 1 new songs")).toBeTruthy()
    expect(button().disabled).toBe(true)
  })

  it("clears the selection and brings it back", () => {
    openDialog([song("One", 1), song("Two", 9)], 8)
    fireEvent.click(screen.getByText("Select what fits"))
    expect(screen.getByText("0 selected")).toBeTruthy()
    expect(button().disabled).toBe(true)
    fireEvent.click(screen.getByText("Select what fits"))
    expect(screen.getByText("1 selected")).toBeTruthy()
  })
})
