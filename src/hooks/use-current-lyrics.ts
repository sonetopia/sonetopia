import { useCallback } from "react"
import { usePlayer } from "@/components/player/PlayerProvider"
import { useLibrary, type Track } from "@/lib/library"
import { useLyrics } from "@/lib/lyrics"

/** Lyrics of the song in the player, fetched only while `enabled`. */
export function useCurrentLyrics(enabled: boolean) {
  const { current } = usePlayer()
  const { setTrackLyrics } = useLibrary()
  // Store a new automatic match, so next time the lyrics load by id in one request.
  const saveMatch = useCallback(
    (track: Track, recordId: number) => {
      void setTrackLyrics(track.id, { lrclibId: recordId, pinned: false }).catch(() => {
        // not critical: the match is simply looked up again next time
      })
    },
    [setTrackLyrics]
  )
  return useLyrics(current, enabled, saveMatch)
}
