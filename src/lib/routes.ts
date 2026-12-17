export const NOW_PLAYING_PATH = "/now-playing"

export const NOW_PLAYING_PANELS = ["queue", "lyrics", "animated"] as const
export type NowPlayingPanel = (typeof NOW_PLAYING_PANELS)[number]

export function isNowPlayingPanel(value: unknown): value is NowPlayingPanel {
  return NOW_PLAYING_PANELS.some((panel) => panel === value)
}

/** The full player with one of its side panels showing. */
export function nowPlayingPath(panel: NowPlayingPanel) {
  return `${NOW_PLAYING_PATH}?panel=${panel}`
}
