import { act, cleanup, render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import * as api from "@/api/playlist-imports"
import type { PlaylistImport } from "@/api/playlist-imports"
import { notify } from "@/components/ui/notification-toast"
import { PlaylistImportsProvider, usePlaylistImports } from "@/lib/playlist-imports"

const refreshPlaylist = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
vi.mock("@/api/playlist-imports")
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: { id: "user" } }) }))
vi.mock("@/lib/library", () => ({ useLibrary: () => ({ refreshPlaylist }) }))
vi.mock("@/components/ui/notification-toast", () => ({ notify: { success: vi.fn(), info: vi.fn() } }))

const item = (values: Partial<PlaylistImport>): PlaylistImport => ({
  id: "import",
  playlistId: "playlist",
  playlistTitle: "Road trip",
  total: 2,
  done: 0,
  finished: false,
  paused: false,
  failures: [],
  ...values,
})

function State() {
  const { imports } = usePlaylistImports()
  return <p>{imports.map((entry) => `${entry.done} of ${entry.total}`).join() || "none"}</p>
}

const serve = (...values: Partial<PlaylistImport>[]) =>
  vi.mocked(api.listPlaylistImports).mockResolvedValue(values.map(item))
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const show = () =>
  render(
    <MemoryRouter>
      <PlaylistImportsProvider>
        <State />
      </PlaylistImportsProvider>
    </MemoryRouter>
  )

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  vi.mocked(api.deletePlaylistImport).mockResolvedValue()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it("asks once and then leaves the server alone when nothing is imported", async () => {
  serve()
  show()
  await pass(60_000)
  expect(api.listPlaylistImports).toHaveBeenCalledOnce()
  expect(refreshPlaylist).not.toHaveBeenCalled()
})

it("shows each new song, and says so once when all are in", async () => {
  serve({ done: 0 })
  show()
  await pass(0)
  expect(screen.getByText("0 of 2")).toBeTruthy()
  expect(refreshPlaylist).toHaveBeenCalledTimes(1)

  serve({ done: 1 })
  await pass(4000)
  await pass(4000)
  expect(screen.getByText("1 of 2")).toBeTruthy()
  expect(refreshPlaylist).toHaveBeenCalledTimes(2)

  serve({ done: 2, finished: true })
  await pass(4000)
  expect(notify.success).toHaveBeenCalledOnce()
  expect(api.deletePlaylistImport).toHaveBeenCalledWith("import")
  expect(screen.getByText("none")).toBeTruthy()

  const asked = vi.mocked(api.listPlaylistImports).mock.calls.length
  serve()
  await pass(60_000)
  expect(vi.mocked(api.listPlaylistImports).mock.calls.length).toBeLessThanOrEqual(asked + 1)
})

it("keeps a finished import whose songs failed, to try them again", async () => {
  serve({ done: 1, finished: true, failures: [{ title: "Song", author: null, error: "Not found on YouTube" }] })
  show()
  await pass(10_000)
  expect(screen.getByText("1 of 2")).toBeTruthy()
  expect(notify.success).not.toHaveBeenCalled()
  expect(notify.info).not.toHaveBeenCalled()
  expect(api.deletePlaylistImport).not.toHaveBeenCalled()
})

it("tells once that songs failed when it was running before", async () => {
  serve({ done: 0 })
  show()
  await pass(0)
  serve({ done: 1, finished: true, failures: [{ title: "Song", author: null, error: "Not found on YouTube" }] })
  await pass(20_000)
  expect(notify.info).toHaveBeenCalledOnce()
  expect(vi.mocked(notify.info).mock.calls[0][0]).toBe("1 song failed")
  expect(api.deletePlaylistImport).not.toHaveBeenCalled()
})
