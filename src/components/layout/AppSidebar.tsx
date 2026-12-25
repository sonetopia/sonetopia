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
import { PlaylistForm } from "@/components/playlist/PlaylistForm"
import { usePlayer } from "@/components/player/PlayerProvider"
import { SleepTimerMenu } from "@/components/player/SleepTimerMenu"
import { Separator } from "@/components/ui/separator"
import { useLibrary } from "@/lib/library"
import { useAuth } from "@/lib/auth"
import { canExportVideo } from "@/lib/features"
import type { AuthUser } from "@/lib/session"
import { useSupport } from "@/components/support/SupportDialog"

type NavItem = {
  to: string
  label: string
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
    allows: (user) => Boolean(user?.isAdmin),
  },
]

export function AppSidebar() {
  const { pathname } = useLocation()
  const { playlists, createPlaylist } = useLibrary()
  const { user } = useAuth()
  const { current } = usePlayer()
  const { openSupport } = useSupport()
  // the mobile sidebar is a sheet, so it has to close itself when a link navigates
  const { setOpenMobile } = useSidebar()
  const closeMobile = () => setOpenMobile(false)

  return (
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
                    tooltip={item.label}
                    isActive={item.to === "/" ? pathname === "/" : pathname.startsWith(item.to)}
                    onClick={closeMobile}
                    render={<NavLink to={item.to} />}
                  >
                    <item.icon />
                    <span>{item.label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
              <SidebarMenuItem>
                <SleepTimerMenu />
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
                    <PlaylistForm
                      submitLabel="Create playlist"
                      onSubmit={async (values) => {
                        await createPlaylist(values)
                      }}
                      trigger={
                        <SidebarMenuButton tooltip="Create playlist">
                          <Plus />
                          <span>New playlist</span>
                        </SidebarMenuButton>
                      }
                    />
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
                        <span>{playlist.name}</span>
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
              tooltip="Support this project"
              onClick={() => {
                closeMobile()
                openSupport("general")
              }}
            >
              <Heart />
              <span>Support this project</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
