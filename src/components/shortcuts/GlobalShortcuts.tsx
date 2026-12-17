import { useEffect, useRef } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { usePlayer } from "@/components/player/PlayerProvider"
import { useShortcutsDialog } from "@/components/shortcuts/ShortcutsDialog"
import { NOW_PLAYING_PATH, nowPlayingPath, type NowPlayingPanel } from "@/lib/routes"
import { hasOpenOverlay, shortcutAction, targetOwnsKey } from "@/lib/shortcuts"

const SEEK_SECONDS = 5

const PANEL_ACTIONS: Record<string, NowPlayingPanel> = {
  queue: "queue",
  lyrics: "lyrics",
  animated: "animated",
}

/**
 * The app-wide keyboard shortcuts. One listener lives for the whole session, above every page,
 * and reads the latest player and route through a ref instead of re-subscribing on each tick.
 */
export function GlobalShortcuts() {
  const player = usePlayer()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const help = useShortcutsDialog()

  const latest = useRef({ player, navigate, pathname, help })
  const positionRef = useRef(player.position)
  useEffect(() => {
    latest.current = { player, navigate, pathname, help }
    positionRef.current = player.position
  })

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      const action = shortcutAction(event)
      if (!action) return
      const { player, navigate, pathname, help } = latest.current

      if (action === "help") {
        // closing it works from inside the dialog; opening needs the page to be free
        if (help.open || !hasOpenOverlay()) {
          event.preventDefault()
          help.toggleShortcuts()
        }
        return
      }

      if (hasOpenOverlay() || targetOwnsKey(event, event.target as Element | null)) return
      if (!player.current) return
      const seeking = action === "seek-back" || action === "seek-forward"
      // holding an arrow keeps seeking; holding anything else must not flip it back and forth
      if (event.repeat && !seeking) return

      const run = (task: () => void) => {
        event.preventDefault()
        task()
      }
      const seekBy = (delta: number) => {
        const clamped = Math.min(player.duration || Infinity, Math.max(0, positionRef.current + delta))
        // updated now so rapid taps add up before the next time update arrives
        positionRef.current = clamped
        player.seek(clamped)
      }

      switch (action) {
        case "play-pause":
          return run(player.toggle)
        case "seek-back":
          return run(() => seekBy(-SEEK_SECONDS))
        case "seek-forward":
          return run(() => seekBy(SEEK_SECONDS))
        case "previous":
          return run(player.previous)
        case "next":
          return run(player.next)
        case "shuffle":
          return run(player.toggleShuffle)
        case "repeat":
          return run(player.cycleRepeat)
        case "now-playing":
          return run(() => {
            if (pathname !== NOW_PLAYING_PATH) navigate(NOW_PLAYING_PATH)
          })
        default: {
          const panel = PANEL_ACTIONS[action]
          if (!panel) return
          // on the full player the panel only changes, so there is no extra history entry
          run(() => navigate(nowPlayingPath(panel), { replace: pathname === NOW_PLAYING_PATH }))
        }
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [])

  return null
}
