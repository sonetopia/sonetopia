import { BadgeCheckIcon, Heart, Info, Keyboard, LogIn, LogOut, Moon, Sun } from "lucide-react"
import { useNavigate } from "react-router-dom"
import { LanguageSubmenu } from "@/components/i18n/LanguageMenu"
import { useAuthDialog } from "@/components/auth/AuthDialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useTheme } from "@/lib/theme"
import { useAuth } from "@/lib/auth"
import { useShortcutsDialog } from "@/components/shortcuts/ShortcutsDialog"
import { useSupport } from "@/components/support/SupportDialog"
import { t, useLang } from "@/lib/i18n"

export function NavUser() {
  useLang()
  const { dark, toggle } = useTheme()
  const { user, signOut } = useAuth()
  const { openAuth } = useAuthDialog()
  const navigate = useNavigate()
  const { openSupport } = useSupport()
  const { openShortcuts } = useShortcutsDialog()

  const name = user?.name || user?.username || t("Account")
  const email = user?.email ?? ""
  const initials = name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()

  function handleSignOut() {
    signOut()
    navigate("/", { replace: true })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="size-9 rounded-full p-0 aria-expanded:bg-muted"
            aria-label={user ? t("Account menu") : t("Guest menu")}
          />
        }
      >
        <Avatar className="size-8">
          <AvatarFallback className="bg-primary font-medium text-primary-foreground">
            {user ? initials : "G"}
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-48" side="bottom" align="end" sideOffset={6}>
        {user ? (
          <>
            <DropdownMenuGroup>
              <DropdownMenuLabel className="p-0 font-normal">
                <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                  <Avatar>
                    <AvatarFallback>{initials}</AvatarFallback>
                  </Avatar>
                  <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{name}</span>
                    <span className="truncate text-xs text-muted-foreground">{email}</span>
                  </div>
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem onClick={() => navigate("/account")}>
                <BadgeCheckIcon />
                {t("Account")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={toggle}>
                {dark ? <Sun /> : <Moon />}
                {dark ? t("Light mode") : t("Dark mode")}
              </DropdownMenuItem>
              <LanguageSubmenu />
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate("/about")}>
              <Info />
              {t("About Sonetopia")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={openShortcuts}>
              <Keyboard />
              {t("Keyboard shortcuts")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => openSupport("general")}>
              <Heart />
              {t("Support this project")}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={handleSignOut}>
              <LogOut />
              {t("Sign out")}
            </DropdownMenuItem>
          </>
        ) : (
          <>
            <DropdownMenuItem onClick={() => navigate("/about")}>
              <Info />
              {t("About Sonetopia")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={openShortcuts}>
              <Keyboard />
              {t("Keyboard shortcuts")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => openSupport("general")}>
              <Heart />
              {t("Support this project")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={toggle}>
              {dark ? <Sun /> : <Moon />}
              {dark ? t("Light mode") : t("Dark mode")}
            </DropdownMenuItem>
            <LanguageSubmenu />
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => openAuth("sign-in")}>
              <LogIn />
              {t("Sign in")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
