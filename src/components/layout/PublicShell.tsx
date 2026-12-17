import { Link, Outlet } from "react-router-dom"
import { ArrowRight, Heart, Moon, Sun } from "lucide-react"
import { Button } from "@/components/ui/button"
import { InstallButton } from "@/components/install/InstallApp"
import { Brand } from "@/components/shared"
import { useTheme } from "@/lib/theme"
import { useSupport } from "@/components/support/SupportDialog"

export function PublicShell() {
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
              aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
              onClick={toggle}
            >
              {dark ? <Sun /> : <Moon />}
            </Button>
            <InstallButton />
            <Button render={<Link to="/" />}>Go to app <ArrowRight /></Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-6 text-xs text-muted-foreground">
          <span>Sonetopia — your sound, everywhere.</span>
          <button
            type="button"
            onClick={() => openSupport("general")}
            className="flex items-center gap-1.5 hover:text-foreground"
          >
            <Heart className="size-3.5" />
            Support this project
          </button>
        </div>
      </footer>
    </div>
  )
}
