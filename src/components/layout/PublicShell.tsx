import { Link, Outlet } from "react-router-dom"
import { ArrowRight, Heart, Moon, Sun } from "lucide-react"
import { Button } from "@/components/ui/button"
import { InstallButton } from "@/components/install/InstallApp"
import { LanguageButton } from "@/components/i18n/LanguageMenu"
import { Brand } from "@/components/shared"
import { GithubMark } from "@/components/shared/GithubMark"
import { useTheme } from "@/lib/theme"
import { useSupport } from "@/components/support/SupportDialog"
import { GITHUB_URL } from "@/lib/support"
import { t, useLang } from "@/lib/i18n"

export function PublicShell() {
  useLang()
  const { dark, toggle } = useTheme()
  const { openSupport } = useSupport()

  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3">
          {/* logo only on phones, to leave room for the buttons */}
          <Brand className="[&>span:last-child]:hidden sm:[&>span:last-child]:block" />
          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label={dark ? t("Switch to light mode") : t("Switch to dark mode")}
              onClick={toggle}
            >
              {dark ? <Sun /> : <Moon />}
            </Button>
            <LanguageButton />
            {/* no avatar here: it sits beside "Go to app", so it shares that button's shape */}
            <InstallButton shape="default" />
            <Button render={<Link to="/" />}>{t("Go to app")} <ArrowRight className="max-[359px]:hidden" /></Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-6 text-xs text-muted-foreground">
          <span>Sonetopia — your sound, everywhere.</span>
          <div className="flex items-center gap-4">
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 whitespace-nowrap hover:text-foreground"
            >
              <GithubMark className="size-3.5" />
              GitHub
            </a>
            <button
              type="button"
              onClick={() => openSupport("general")}
              className="flex items-center gap-1.5 whitespace-nowrap hover:text-foreground"
            >
              <Heart className="size-3.5" />
              {t("Support this project")}
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}
