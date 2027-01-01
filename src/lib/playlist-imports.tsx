import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { useNavigate } from "react-router-dom"
import {
  deletePlaylistImport,
  listPlaylistImports,
  retryPlaylistImport,
  startPlaylistImport,
  type PlaylistImport,
} from "@/api/playlist-imports"
import { notify } from "@/components/ui/notification-toast"
import { useAuth } from "@/lib/auth"
import { useLibrary } from "@/lib/library"
import { t, useLang } from "@/lib/i18n"

const POLL_MS = 4000

type PlaylistImportsValue = {
  imports: PlaylistImport[]
  running: PlaylistImport | undefined
  start: (input: Parameters<typeof startPlaylistImport>[0]) => Promise<PlaylistImport>
  retry: (id: string) => Promise<void>
  /** Stops an import, or clears a finished one. */
  remove: (id: string) => Promise<void>
}

const PlaylistImportsContext = createContext<PlaylistImportsValue | null>(null)

/** Follows the imports that the server works on, and lets their songs appear in the library one by one. */
export function PlaylistImportsProvider({ children }: { children: ReactNode }) {
  useLang()
  const { user } = useAuth()
  const { refreshPlaylist } = useLibrary()
  const navigate = useNavigate()
  const [imports, setImports] = useState<PlaylistImport[]>([])
  /** Songs per import that the library shows already. */
  const shown = useRef(new Map<string, number>())
  /** Seen while they were running. */
  const watched = useRef(new Set<string>())
  const announced = useRef(new Set<string>())
  const userId = user?.id
  const running = imports.find((item) => !item.finished)
  const isRunning = Boolean(running)

  const update = useCallback(async () => {
    const latest = await listPlaylistImports()
    for (const item of latest) {
      if (shown.current.get(item.id) !== item.done) {
        await refreshPlaylist(item.playlistId)
        shown.current.set(item.id, item.done)
      }
    }
    setImports(latest)

    for (const item of latest) {
      if (!item.finished) {
        watched.current.add(item.id)
        continue
      }
      const failed = item.failures.length
      const wasWatched = watched.current.delete(item.id)
      const view = {
        children: t("View"),
        onClick: () => navigate(`/playlists/${encodeURIComponent(item.playlistId)}`),
      }
      if (failed > 0) {
        // It stays on the page of the playlist, so there is no need to repeat this on every visit.
        if (wasWatched) notify.info(failed === 1 ? t("1 song failed") : t("{count} songs failed", { count: failed }), undefined, view)
        continue
      }
      if (announced.current.has(item.id)) continue
      // Nothing left to say about this one but that it is done, also when that was while the tab was closed.
      announced.current.add(item.id)
      notify.success(t("Playlist imported"), undefined, view)
      await deletePlaylistImport(item.id)
      setImports((prev) => prev.filter((other) => other.id !== item.id))
    }
  }, [navigate, refreshPlaylist])

  useEffect(() => {
    if (!userId) return
    let timer: number | undefined
    let stopped = false

    async function poll() {
      // A hidden tab catches up on a running import when it is looked at again.
      if (!document.hidden || !isRunning) await update().catch(() => undefined)
      if (!stopped && isRunning) timer = window.setTimeout(poll, POLL_MS)
    }

    // Right after a start the server has nothing new to tell yet.
    timer = window.setTimeout(poll, isRunning ? POLL_MS : 0)
    return () => {
      stopped = true
      window.clearTimeout(timer)
    }
  }, [userId, isRunning, update])

  const start = useCallback<PlaylistImportsValue["start"]>(
    async (input) => {
      const started = await startPlaylistImport(input)
      await refreshPlaylist(started.playlistId)
      shown.current.set(started.id, started.done)
      watched.current.add(started.id)
      setImports((prev) => [started, ...prev])
      return started
    },
    [refreshPlaylist]
  )

  const retry = useCallback(async (id: string) => {
    const retried = await retryPlaylistImport(id)
    watched.current.add(id)
    setImports((prev) => prev.map((item) => (item.id === id ? retried : item)))
  }, [])

  const remove = useCallback(async (id: string) => {
    await deletePlaylistImport(id)
    setImports((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const value = useMemo(
    () => ({ imports: userId ? imports : [], running, start, retry, remove }),
    [userId, imports, running, start, retry, remove]
  )
  return <PlaylistImportsContext.Provider value={value}>{children}</PlaylistImportsContext.Provider>
}

export function usePlaylistImports() {
  const context = useContext(PlaylistImportsContext)
  if (!context) throw new Error("usePlaylistImports must be used inside PlaylistImportsProvider")
  return context
}
