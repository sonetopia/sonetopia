/** How long typing has to pause before a search is sent. */
export const SEARCH_DEBOUNCE_MS = 600
/** Shorter input matches almost anything and is not worth a request. */
export const MIN_SEARCH_LENGTH = 3

export function isSearchable(query: string) {
  return query.trim().length >= MIN_SEARCH_LENGTH
}
