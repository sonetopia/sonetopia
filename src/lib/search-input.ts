/** How long typing has to pause before a search is sent. */
export const SEARCH_DEBOUNCE_MS = 600
/** Longer for songs: YouTube refuses a server that searches a lot, and then nobody finds anything. */
export const SONG_SEARCH_DEBOUNCE_MS = 1200
/** Shorter input matches almost anything and is not worth a request. */
export const MIN_SEARCH_LENGTH = 3

export function isSearchable(query: string) {
  return query.trim().length >= MIN_SEARCH_LENGTH
}
