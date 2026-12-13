import { useEffect, useState } from "react"
import { cn } from "cn"
import { MoonStar, TimerOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { usePlayer } from "@/components/player/PlayerProvider"
import { formatDuration } from "@/lib/library"

const PRESETS = [
  { minutes: 15, label: "15 minutes" },
  { minutes: 30, label: "30 minutes" },
  { minutes: 45, label: "45 minutes" },
  { minutes: 60, label: "1 hour" },
  { minutes: 90, label: "1.5 hours" },
]

function useCountdown(endsAt: number | null) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (endsAt === null) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [endsAt])
  return endsAt === null ? null : Math.max(0, Math.ceil((endsAt - now) / 1000))
}

export function SleepTimerMenu({ className }: { className?: string }) {
  const { sleepTimer, setSleepTimer } = usePlayer()
  const remaining = useCountdown(sleepTimer?.kind === "time" ? sleepTimer.endsAt : null)
  const active = sleepTimer !== null
  const status =
    sleepTimer?.kind === "track"
      ? "End of track"
      : remaining !== null
        ? formatDuration(remaining)
        : null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size={status ? "sm" : "icon-sm"}
            aria-label={status ? `Sleep timer: ${status}` : "Sleep timer"}
            className={cn(active && "text-primary hover:text-primary", className)}
          />
        }
      >
        <MoonStar className="size-5" />
        {status ? <span className="text-xs tabular-nums">{status}</span> : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="w-44" sideOffset={4}>
        <DropdownMenuLabel>Stop playback after</DropdownMenuLabel>
        {PRESETS.map((preset) => (
          <DropdownMenuItem key={preset.minutes} onClick={() => setSleepTimer(preset.minutes)}>
            {preset.label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem onClick={() => setSleepTimer("track")}>End of this track</DropdownMenuItem>
        {active ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setSleepTimer(null)}>
              <TimerOff />
              Turn off timer
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
