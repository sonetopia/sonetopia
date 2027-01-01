import { useEffect, useRef } from "react"
import { Outlet, useNavigate } from "react-router-dom"
import { LoaderCircle } from "lucide-react"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar"
import { cn } from "cn"
import { AppSidebar } from "@/components/layout/AppSidebar"
import { InstallButton } from "@/components/install/InstallApp"
import { NavUser } from "@/components/layout/NavUser"
import { PlayerBar } from "@/components/player/PlayerBar"
import { usePlayer } from "@/components/player/PlayerProvider"
import { Brand } from "@/components/shared"
import { useAuth } from "@/lib/auth"
import { NOW_PLAYING_PATH } from "@/lib/routes"
import { t, useLang } from "@/lib/i18n"

/** The player lives above the router, so it asks for the full player and the router opens it. */
function useSurfaceNowPlaying() {
  const { nowPlayingRequest } = usePlayer()
  const navigate = useNavigate()
  const handled = useRef(nowPlayingRequest)

  useEffect(() => {
    if (nowPlayingRequest === handled.current) return
    handled.current = nowPlayingRequest
    navigate(NOW_PLAYING_PATH)
  }, [nowPlayingRequest, navigate])
}

export function AppShell() {
  useLang()
  const { current } = usePlayer()
  const { loading } = useAuth()
  useSurfaceNowPlaying()

  if (loading) {
    return (
      <div className="grid min-h-svh place-items-center text-sm text-muted-foreground">
        <span className="flex items-center gap-2">
          <LoaderCircle className="size-4 animate-spin" />
          {t("Loading your library...")}
        </span>
      </div>
    )
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur">
          <SidebarTrigger className="-ml-1" />
          <Brand subtitle={t("Audio library")} className="md:hidden" />
          <div className="ml-auto mr-3 flex items-center gap-2">
            <InstallButton />
            <NavUser />
          </div>
        </header>

        <main
          className={cn(
            "min-w-0 flex-1 px-4 py-5 sm:px-6",
            current ? "pb-[calc(var(--player-bar-height,4.5rem)+2rem)]" : "pb-10"
          )}
        >
          <Outlet />
        </main>
      </SidebarInset>
      <PlayerBar />
    </SidebarProvider>
  )
}
