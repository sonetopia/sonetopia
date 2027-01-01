import { useEffect, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { SegmentedControl } from "@/components/ui/segmented-control"
import {
  MAX_SLEEP_MINUTES,
  clockInputValue,
  describeMinutes,
  formatClock,
  minutesUntil,
  nextClockTime,
} from "@/lib/sleep-timer"
import { t, useLang } from "@/lib/i18n"

export type SleepTimerTab = "duration" | "clock"

const TABS = [
  { value: "duration", label: "Duration" },
  { value: "clock", label: "Stop at" },
] as const

const toInt = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value) : NaN)

type SleepTimerDialogProps = {
  open: boolean
  /** Changes on every opening, so the inputs start fresh each time. */
  session: number
  tab: SleepTimerTab
  onTabChange: (tab: SleepTimerTab) => void
  onClose: () => void
  /** Minutes until playback stops (may be fractional for a clock time). */
  onConfirm: (minutes: number) => void
}

/** One dialog, two ways to say when playback stops: after a duration, or at a clock time. */
export function SleepTimerDialog({
  open,
  session,
  tab,
  onTabChange,
  onClose,
  onConfirm,
}: SleepTimerDialogProps) {
  useLang()
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? null : onClose())}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("Sleep timer")}</DialogTitle>
          <DialogDescription>{t("Choose how long to keep playing, or when to stop.")}</DialogDescription>
        </DialogHeader>
        <SleepTimerForm
          key={session}
          tab={tab}
          onTabChange={onTabChange}
          onCancel={onClose}
          onConfirm={onConfirm}
        />
      </DialogContent>
    </Dialog>
  )
}

function SleepTimerForm({
  tab,
  onTabChange,
  onCancel,
  onConfirm,
}: {
  tab: SleepTimerTab
  onTabChange: (tab: SleepTimerTab) => void
  onCancel: () => void
  onConfirm: (minutes: number) => void
}) {
  useLang()
  // Both tabs keep their input while the user switches between them.
  const [hours, setHours] = useState("0")
  const [minutes, setMinutes] = useState("30")
  const [clock, setClock] = useState(() => clockInputValue(new Date(), 60))
  // The previews depend on the current time; keep them fresh while the dialog stays open.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000)
    return () => window.clearInterval(id)
  }, [])

  const durationHours = toInt(hours)
  const durationMinutes = toInt(minutes)
  const durationTotal = durationHours * 60 + durationMinutes
  const durationError =
    Number.isNaN(durationTotal) || durationMinutes > 59
      ? t("Enter whole hours and minutes (0–59).")
      : durationTotal < 1
        ? t("Set at least one minute.")
        : durationTotal > MAX_SLEEP_MINUTES
          ? t("The timer can run for at most 24 hours.")
          : null

  const clockTarget = nextClockTime(clock, now)
  const clockMinutes = minutesUntil(clock, now)
  const tomorrow = clockTarget !== null && clockTarget.getDate() !== now.getDate()

  const valid = tab === "duration" ? durationError === null : clockMinutes !== null
  const preview =
    tab === "duration"
      ? durationError ??
        t("Stops at {time}", { time: formatClock(new Date(now.getTime() + durationTotal * 60_000)) })
      : clockMinutes === null
        ? t("Pick a time.")
        : t(tomorrow ? "Stops in {duration} (tomorrow)" : "Stops in {duration}", {
            duration: describeMinutes(clockMinutes),
          })

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!valid) return
    if (tab === "duration") {
      onConfirm(durationTotal)
      return
    }
    // measure against the moment of confirming, not the last preview refresh
    const until = minutesUntil(clock, new Date())
    if (until !== null) onConfirm(until)
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <SegmentedControl
        aria-label={t("Timer type")}
        value={tab}
        onValueChange={onTabChange}
        options={TABS.map((item) => ({ ...item, label: t(item.label) }))}
        className="flex w-full"
      />

      {tab === "duration" ? (
        <div className="grid grid-cols-2 gap-3">
          <Field>
            <FieldLabel htmlFor="sleep-hours">{t("Hours")}</FieldLabel>
            <Input
              id="sleep-hours"
              type="number"
              inputMode="numeric"
              min={0}
              max={24}
              value={hours}
              onChange={(event) => setHours(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="sleep-minutes">{t("Minutes")}</FieldLabel>
            <Input
              id="sleep-minutes"
              type="number"
              inputMode="numeric"
              min={0}
              max={59}
              autoFocus
              value={minutes}
              onChange={(event) => setMinutes(event.target.value)}
            />
          </Field>
        </div>
      ) : (
        <Field>
          <FieldLabel htmlFor="sleep-clock">{t("Stop playback at")}</FieldLabel>
          <Input
            id="sleep-clock"
            type="time"
            autoFocus
            value={clock}
            onChange={(event) => setClock(event.target.value)}
          />
        </Field>
      )}

      <p
        aria-live="polite"
        className={valid ? "text-sm text-muted-foreground" : "text-sm text-destructive"}
      >
        {preview}
      </p>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          {t("Cancel")}
        </Button>
        <Button type="submit" disabled={!valid}>
          {t("Start timer")}
        </Button>
      </DialogFooter>
    </form>
  )
}
