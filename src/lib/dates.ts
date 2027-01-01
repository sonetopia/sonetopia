const pad = (value: number) => String(value).padStart(2, "0")

/** "31/12/2026", the same in every language. Null when the value is not a date. */
export function formatDate(value?: string | number | Date | null) {
  if (value == null || value === "") return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`
}

/** "31/12/2026 23:05" */
export function formatDateTime(value?: string | number | Date | null) {
  const day = formatDate(value)
  if (day === null) return null
  const date = new Date(value as string | number | Date)
  return `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
