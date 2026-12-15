import { useEffect, useState } from "react"
import { Check, MoonStar, TimerOff } from "lucide-react"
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
import { formatDuration } from "@/lib/library"

const PRESETS = [
  { minutes: 15, label: "15 minutes" },
  { minutes: 30, label: "30 minutes" },
  { minutes: 45, label: "45 minutes" },
  { minutes: 60, label: "1 hour" },
  { minutes: 90, label: "1.5 hours" },
]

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
  const { sleepTimer, setSleepTimer } = usePlayer()
  const { isMobile, setOpenMobile } = useSidebar()
  const remaining = useCountdown(sleepTimer?.kind === "time" ? sleepTimer : null)
  const status =
    sleepTimer?.kind === "track"
      ? "End of track"
      : remaining !== null
        ? formatDuration(remaining)
        : null

  const choose = (value: number | "track" | null) => {
    setSleepTimer(value)
    setOpenMobile(false)
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <SidebarMenuButton
            tooltip={status ? `Sleep timer · ${status}` : "Sleep timer"}
            isActive={sleepTimer !== null}
          />
        }
      >
        <MoonStar />
        <span>Sleep timer</span>
      </DropdownMenuTrigger>
      {status ? <SidebarMenuBadge>{status}</SidebarMenuBadge> : null}
      <DropdownMenuContent
        side={isMobile ? "bottom" : "right"}
        align="start"
        sideOffset={4}
        className="w-48"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>Stop playback after</DropdownMenuLabel>
          {PRESETS.map((preset) => (
            <DropdownMenuItem key={preset.minutes} onClick={() => choose(preset.minutes)}>
              {preset.label}
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem onClick={() => choose("track")}>
            End of this track
            {sleepTimer?.kind === "track" ? <Check className="ml-auto" /> : null}
          </DropdownMenuItem>
        </DropdownMenuGroup>
        {sleepTimer ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => choose(null)}>
              <TimerOff />
              Turn off timer
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
