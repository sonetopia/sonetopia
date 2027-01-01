import { useEffect, useState } from "react"
import { Check, Clock, MoonStar, SlidersHorizontal, TimerOff } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SidebarMenuBadge, SidebarMenuButton, useSidebar } from "@/components/ui/sidebar"
import { usePlayer } from "@/components/player/PlayerProvider"
import { SleepTimerDialog, type SleepTimerTab } from "@/components/player/SleepTimerDialog"
import { formatDuration } from "@/lib/library"
import { t, useLang } from "@/lib/i18n"

const PRESETS = [15, 30, 45, 60, 90]

const presetLabel = (minutes: number) =>
  minutes === 60
    ? t("1 hour")
    : minutes === 90
      ? t("1.5 hours")
      : t("{count} minutes", { count: minutes })

/**
 * Seconds left, ticking once a second. `now` only advances while a timer runs, so right after a
 * timer is set it is stale (page load, or the last tick of an earlier timer); never count from
 * before `startedAt`, or the first frame shows a few seconds (or minutes) too many.
 */
function useCountdown(timer: { startedAt: number; endsAt: number } | null) {
  const [now, setNow] = useState(() => Date.now())
  const endsAt = timer?.endsAt ?? null
  useEffect(() => {
    if (endsAt === null) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [endsAt])
  if (!timer) return null
  return Math.max(0, Math.ceil((timer.endsAt - Math.max(now, timer.startedAt)) / 1000))
}

/** Sidebar entry: pick when playback stops; shows the countdown while a timer runs. */
export function SleepTimerMenu() {
  useLang()
  const { sleepTimer, setSleepTimer } = usePlayer()
  const { isMobile, setOpenMobile } = useSidebar()
  const remaining = useCountdown(sleepTimer?.kind === "time" ? sleepTimer : null)
  const status =
    sleepTimer?.kind === "track"
      ? t("End of track")
      : remaining !== null
        ? formatDuration(remaining)
        : null

  const [dialog, setDialog] = useState<{ open: boolean; tab: SleepTimerTab; session: number }>({
    open: false,
    tab: "duration",
    session: 0,
  })

  const choose = (value: number | "track" | null) => {
    setSleepTimer(value)
    setOpenMobile(false)
  }

  // On mobile the sidebar is a sheet that unmounts this menu when it closes, so it stays open
  // behind the dialog and closes once a timer is chosen.
  const openDialog = (tab: SleepTimerTab) =>
    setDialog((prev) => ({ open: true, tab, session: prev.session + 1 }))
  const closeDialog = () => setDialog((prev) => ({ ...prev, open: false }))

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <SidebarMenuButton
              tooltip={status ? t("Sleep timer · {status}", { status }) : t("Sleep timer")}
              isActive={sleepTimer !== null}
            />
          }
        >
          <MoonStar />
          <span>{t("Sleep timer")}</span>
        </DropdownMenuTrigger>
        {status ? <SidebarMenuBadge>{status}</SidebarMenuBadge> : null}
        <DropdownMenuContent
          side={isMobile ? "bottom" : "right"}
          align="start"
          sideOffset={4}
          className="w-48"
        >
          <DropdownMenuGroup>
            <DropdownMenuLabel>{t("Stop playback after")}</DropdownMenuLabel>
            {PRESETS.map((minutes) => (
              <DropdownMenuItem key={minutes} onClick={() => choose(minutes)}>
                {presetLabel(minutes)}
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem onClick={() => choose("track")}>
              {t("End of this track")}
              {sleepTimer?.kind === "track" ? <Check className="ml-auto" /> : null}
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => openDialog("duration")}>
            <SlidersHorizontal />
            {t("Custom…")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openDialog("clock")}>
            <Clock />
            {t("Stop at…")}
          </DropdownMenuItem>
          {sleepTimer ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => choose(null)}>
                <TimerOff />
                {t("Turn off timer")}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <SleepTimerDialog
        open={dialog.open}
        session={dialog.session}
        tab={dialog.tab}
        onTabChange={(tab) => setDialog((prev) => ({ ...prev, tab }))}
        onClose={closeDialog}
        onConfirm={(minutes) => {
          closeDialog()
          choose(minutes)
        }}
      />
    </>
  )
}
