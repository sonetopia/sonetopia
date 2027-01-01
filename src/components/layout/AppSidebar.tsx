import { useState } from "react"
import { Link, NavLink, useLocation } from "react-router-dom"
import {
  Clapperboard,
  HardDriveUpload,
  Heart,
  LayoutDashboard,
  Library,
  ListMusic,
  ListOrdered,
  Megaphone,
  Plus,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar"
import type { PlaylistImport } from "@/api/playlist-imports"
import { PlaylistForm } from "@/components/playlist/PlaylistForm"
import { usePlayer } from "@/components/player/PlayerProvider"
import { EqualizerDialog, EqualizerMenu } from "@/components/player/EqualizerMenu"
import { SleepTimerMenu } from "@/components/player/SleepTimerMenu"
import { Separator } from "@/components/ui/separator"
import { useLibrary } from "@/lib/library"
import { usePlaylistImports } from "@/lib/playlist-imports"
import { useAuth } from "@/lib/auth"
import { canExportVideo, promoStudioInMenu } from "@/lib/features"
import type { AuthUser } from "@/lib/session"
import { useSupport } from "@/components/support/SupportDialog"
import { t, useLang, type Message } from "@/lib/i18n"

type NavItem = {
  to: string
  label: Message
  icon: LucideIcon
  /** Who sees it; everyone when left out. */
  allows?: (user: AuthUser | undefined) => boolean
}

const NAV: NavItem[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/library", label: "Library", icon: Library },
  { to: "/queue", label: "Queue", icon: ListOrdered },
  { to: "/upload", label: "Add audio", icon: HardDriveUpload },
  { to: "/exports", label: "Exports", icon: Clapperboard, allows: canExportVideo },
  {
    to: "/promo-studio",
    label: "Promo studio",
    icon: Megaphone,
    allows: (user) => Boolean(user?.isAdmin) && promoStudioInMenu(),
  },
]

/** Shows from every page that a playlist is still being imported, or that songs of it failed. */
function ImportMark({ item }: { item: PlaylistImport | undefined }) {
  useLang()
  if (!item) return null
  if (item.finished) {
    if (item.failures.length === 0) return null
    return <TriangleAlert aria-label={t("Songs failed")} className="ml-auto shrink-0 text-destructive" />
  }
  return (
    <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">
      {item.done + item.failures.length}/{item.total}
    </span>
  )
}

export function AppSidebar() {
  useLang()
  const { pathname } = useLocation()
  const { playlists, createPlaylist } = useLibrary()
  const { imports } = usePlaylistImports()
  const { user } = useAuth()
  const { current } = usePlayer()
  const { openSupport } = useSupport()
  // the mobile sidebar is a sheet, so it has to close itself when a link navigates
  const { setOpenMobile } = useSidebar()
  const closeMobile = () => setOpenMobile(false)
  const [playlistFormOpen, setPlaylistFormOpen] = useState(false)
  const [equalizerOpen, setEqualizerOpen] = useState(false)

  return (
    <>
      <Sidebar
        collapsible="icon"
        className={current ? "h-[calc(100svh-var(--player-bar-height,4.5rem))]" : undefined}
      >
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                tooltip="Sonetopia"
                onClick={closeMobile}
                render={<Link to="/" />}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-lg text-primary-foreground">
                  <img src="/logo-orange-small.png" alt="Sonetopia" className="size-7" />
                </span>
                <span className="grid flex-1 text-left leading-tight">
                  <span className="truncate font-heading text-sm font-semibold">Sonetopia</span>
                  <span className="truncate text-[11px] text-muted-foreground">
                    Your sound, everywhere.
                  </span>
                </span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent className="scrollbar-none">
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu className="space-y-1">
                {NAV.filter((item) => item.allows?.(user) ?? true).map((item) => (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton
                      tooltip={t(item.label)}
                      isActive={item.to === "/" ? pathname === "/" : pathname.startsWith(item.to)}
                      onClick={closeMobile}
                      render={<NavLink to={item.to} />}
                    >
                      <item.icon />
                      <span>{t(item.label)}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
                <SidebarMenuItem>
                  <SleepTimerMenu />
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <EqualizerMenu
                    onOpen={() => {
                      closeMobile()
                      setEqualizerOpen(true)
                    }}
                  />
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          {user ? (
            <>
              <div className="ps-3 pe-4 mb-2 mt-3">
                <Separator />
              </div>

              <SidebarGroup>
                <SidebarGroupContent>
                  <SidebarMenu className="space-y-1">
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        tooltip={t("Create playlist")}
                        onClick={() => {
                          closeMobile()
                          setPlaylistFormOpen(true)
                        }}
                      >
                        <Plus />
                        <span>{t("New playlist")}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                    {playlists.map((playlist) => (
                      <SidebarMenuItem key={playlist.id}>
                        <SidebarMenuButton
                          tooltip={playlist.name}
                          isActive={pathname === `/playlists/${playlist.id}`}
                          onClick={closeMobile}
                          render={<NavLink to={`/playlists/${playlist.id}`} />}
                        >
                          <ListMusic />
                          <span className="min-w-0 truncate">{playlist.name}</span>
                          <ImportMark item={imports.find((item) => item.playlistId === playlist.id)} />
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </>
          ) : null}
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                tooltip={t("Support this project")}
                onClick={() => {
                  closeMobile()
                  openSupport("general")
                }}
              >
                <Heart />
                <span>{t("Support this project")}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      {/* outside the sidebar, which closes on a phone when one of these opens */}
      <PlaylistForm
        open={playlistFormOpen}
        onOpenChange={setPlaylistFormOpen}
        submitLabel={t("Create playlist")}
        onSubmit={async (values) => {
          await createPlaylist(values)
        }}
      />
      <EqualizerDialog open={equalizerOpen} onOpenChange={setEqualizerOpen} />
    </>
  )
}
