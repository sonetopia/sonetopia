import { ArrowDown, ArrowUp, MoreHorizontal, Play, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { usePlayer } from "@/components/player/PlayerProvider"
import { t, useLang } from "@/lib/i18n"

export function QueueTrackActions({ index, isLast }: { index: number; isLast: boolean }) {
  useLang()
  const { jumpTo, moveInQueue, removeFromQueue } = usePlayer()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon-sm" aria-label={t("Actions for queue item {position}", { position: index + 1 })} />
        }
      >
        <MoreHorizontal />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-45" sideOffset={4}>
        <DropdownMenuItem onClick={() => jumpTo(index)}>
          <Play />
          {t("Play now")}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={index === 0} onClick={() => moveInQueue(index, -1)}>
          <ArrowUp />
          {t("Move up")}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={isLast} onClick={() => moveInQueue(index, 1)}>
          <ArrowDown />
          {t("Move down")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => removeFromQueue(index)}>
          <Trash2 />
          {t("Remove from queue")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}