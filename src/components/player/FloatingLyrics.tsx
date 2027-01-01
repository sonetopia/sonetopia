import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import { createPortal } from "react-dom"
import { notify } from "@/components/ui/notification-toast"
import { StageWindowContext, type StageWindow } from "@/lib/stage-window"
import { t, useLang } from "@/lib/i18n"

const FloatingStage = lazy(() =>
  import("@/components/player/FloatingStage").then((m) => ({ default: m.FloatingStage }))
)

/** Not in every browser: Chrome, Edge and Firefox on a computer have it, phones and Safari do not. */
type PictureInPicture = {
  requestWindow: (options: { width: number; height: number }) => Promise<StageWindow>
}
const pictureInPicture = () =>
  (window as { documentPictureInPicture?: PictureInPicture }).documentPictureInPicture

/** The browser remembers the size that someone gave it, and starts with this one. */
const SIZE = { width: 480, height: 270 }

type FloatingLyrics = {
  isSupported: boolean
  isOpen: boolean
  /** Only works in answer to a click. */
  open: () => void
  close: () => void
}

const FloatingLyricsContext = createContext<FloatingLyrics>({
  isSupported: false,
  isOpen: false,
  open: () => {},
  close: () => {},
})

/** The small window that shows the animated lyrics on top of everything else. */
export const useFloatingLyrics = () => useContext(FloatingLyricsContext)

/** The new window starts empty; the lyrics look the same in it once it has the styles of the page. */
async function dress(view: StageWindow) {
  view.document.documentElement.className = document.documentElement.className
  view.document.documentElement.lang = document.documentElement.lang
  const loading: Promise<unknown>[] = []
  for (const sheet of document.head.querySelectorAll("style, link[rel=stylesheet]")) {
    const copy = view.document.importNode(sheet, true)
    if (sheet instanceof HTMLLinkElement && copy instanceof view.HTMLLinkElement) {
      copy.href = sheet.href
      // fonts from elsewhere may come later, but the page's own styles decide what goes where
      if (new URL(sheet.href).origin === location.origin) {
        loading.push(new Promise((resolve) => (copy.onload = copy.onerror = resolve)))
      }
    }
    view.document.head.append(copy)
  }
  await Promise.all(loading)
}

/** Above the pages, so the window stays while someone looks around in the app. */
export function FloatingLyricsProvider({ children }: { children: ReactNode }) {
  useLang()
  const [view, setView] = useState<StageWindow | null>(null)

  const open = useCallback(async () => {
    try {
      const next = await pictureInPicture()?.requestWindow(SIZE)
      if (!next) return
      next.addEventListener("pagehide", () => setView((now) => (now === next ? null : now)))
      await dress(next)
      if (!next.closed) setView(next)
    } catch {
      notify.error(t("Could not open the floating window"))
    }
  }, [])

  // also when the page behind it goes away, for example after signing out
  useEffect(() => () => view?.close(), [view])

  const value = useMemo(
    () => ({
      isSupported: pictureInPicture() !== undefined,
      isOpen: view !== null,
      open: () => void open(),
      close: () => setView(null),
    }),
    [view, open]
  )

  return (
    <FloatingLyricsContext value={value}>
      {children}
      {view
        ? createPortal(
            <StageWindowContext value={view}>
              <Suspense fallback={null}>
                <FloatingStage />
              </Suspense>
            </StageWindowContext>,
            view.document.body
          )
        : null}
    </FloatingLyricsContext>
  )
}
