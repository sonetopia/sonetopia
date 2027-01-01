import { t } from "@/lib/i18n"

/** Longest timer the dialog accepts. */
export const MAX_SLEEP_MINUTES = 24 * 60

const MINUTE_MS = 60_000

/** "23:30" → the next moment the clock shows that time, today or tomorrow. */
export function nextClockTime(time: string, now: Date): Date | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time)
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours > 23 || minutes > 59) return null
  const target = new Date(now)
  target.setHours(hours, minutes, 0, 0)
  if (target.getTime() <= now.getTime()) target.setDate(target.getDate() + 1)
  return target
}

/** Minutes (fractional) from `now` until the clock next shows `time`. */
export function minutesUntil(time: string, now: Date): number | null {
  const target = nextClockTime(time, now)
  return target ? (target.getTime() - now.getTime()) / MINUTE_MS : null
}

/** "HH:MM" for an <input type="time">, `offsetMinutes` from `now`, rounded up to 5 minutes. */
export function clockInputValue(now: Date, offsetMinutes: number): string {
  const target = new Date(now.getTime() + offsetMinutes * MINUTE_MS)
  const rounded = Math.ceil(target.getMinutes() / 5) * 5
  target.setMinutes(rounded, 0, 0)
  return `${String(target.getHours()).padStart(2, "0")}:${String(target.getMinutes()).padStart(2, "0")}`
}

/** "1 hr 5 min", "45 min", "less than a minute". */
export function describeMinutes(minutes: number): string {
  const total = Math.round(minutes)
  if (total < 1) return t("less than a minute")
  const hours = Math.floor(total / 60)
  const rest = total % 60
  if (hours === 0) return t("{count} min", { count: rest })
  return rest === 0
    ? t("{hours} hr", { hours })
    : t("{hours} hr {minutes} min", { hours, minutes: rest })
}

/** "23:30", in the user's locale. */
export function formatClock(date: Date): string {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}
