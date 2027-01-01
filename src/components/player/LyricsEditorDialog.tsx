import { Fragment, useCallback, useEffect, useRef, useState, type RefObject } from "react"
import { cn } from "cn"
import { ArrowLeft, ArrowRight, LoaderCircle, Minus, Pause, Play, Plus, Undo2 } from "lucide-react"
import { SeekSlider } from "@/components/player/SeekSlider"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { notify } from "@/components/ui/notification-toast"
import { SegmentedControl } from "@/components/ui/segmented-control"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useAudioValue, useDuration, useEditorAudio } from "@/hooks/use-editor-audio"
import { formatDuration, useLibrary, type Track } from "@/lib/library"
import { getLyrics } from "@/lib/lyrics"
import {
  checkLines,
  firstUntimed,
  lineAt,
  linesFromLyrics,
  loadDraft,
  lyricsFile,
  mergeText,
  nextLine,
  parseSeconds,
  preciseTime,
  sameLines,
  saveDraft,
  setTime,
  shiftTimes,
  startsTooEarly,
  textOf,
  timeParts,
  type EditorLine,
  type LyricsCheck,
} from "@/lib/lyrics-editor"
import { targetOwnsKey } from "@/lib/shortcuts"
import { lyricsFileError } from "@/lib/storage"
import { t, tNodes, useLang } from "@/lib/i18n"

const TABS = [
  { value: "text", label: "Text" },
  { value: "timing", label: "Timing" },
] as const
type Tab = (typeof TABS)[number]["value"]

const RATES = [1, 0.75, 0.5]
/** A short jump, enough to hear the last line again. */
const JUMP_SECONDS = 2
const UNDO_LIMIT = 100

/** Marks what takes the focus when the editor opens; on its own the dialog picks the close button. */
const START = { "data-editor-start": "", autoFocus: true }
/** On a phone, focusing the text field right away would cover half the editor with a keyboard. */
const hasKeyboard = () => !window.matchMedia?.("(pointer: coarse)").matches

/** Writes the lyrics of a song, or corrects their words and times, and saves them as its own file. */
export function LyricsEditorDialog({
  open,
  onOpenChange,
  track,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  track: Track
}) {
  useLang()
  // it stays on the song it was opened for, even if the queue moves on
  const [opened, setOpened] = useState<Track | null>(null)
  if (open && !opened) setOpened(track)
  if (!open && opened) setOpened(null)
  const song = opened ?? track
  const contentRef = useRef<HTMLDivElement>(null)

  function close() {
    if (loadDraft(song.id)) {
      notify.success(t("Draft kept"), t("Open the editor again to go on. The song's lyrics did not change."))
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent
        ref={contentRef}
        initialFocus={() =>
          contentRef.current?.querySelector<HTMLElement>("[data-editor-start]") ?? true
        }
        overlayClassName="bg-black/40! supports-backdrop-filter:backdrop-blur-md!"
        className="flex h-[92svh] max-h-[48rem] flex-col gap-3 overflow-hidden sm:max-w-xl"
      >
        <DialogHeader className="shrink-0">
          <DialogTitle>{t("Edit lyrics")}</DialogTitle>
          <DialogDescription className="truncate pr-6">{song.title}</DialogDescription>
        </DialogHeader>
        {opened ? (
          <EditorLoader key={opened.id} track={opened} onSaved={() => onOpenChange(false)} />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function EditorLoader({ track, onSaved }: { track: Track; onSaved: () => void }) {
  useLang()
  const [lines, setLines] = useState<EditorLine[] | "error" | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stale = false
    getLyrics(track).then(
      ({ lyrics }) => !stale && setLines(linesFromLyrics(lyrics)),
      () => !stale && setLines("error")
    )
    return () => {
      stale = true
    }
    // the song is fixed while the editor is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track.id, attempt])

  if (lines === null) {
    return (
      <p className="flex flex-1 items-center justify-center gap-2 text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" />
        {t("Getting the current lyrics…")}
      </p>
    )
  }
  if (lines === "error") {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
        <p>{t("Could not load the current lyrics.")}</p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setLines(null)
              setAttempt((count) => count + 1)
            }}
          >
            {t("Try again")}
          </Button>
          {/* saving replaces the user's own file, so not without having seen what is in it */}
          {track.hasLyricsFile ? null : (
            <Button variant="ghost" size="sm" onClick={() => setLines([])}>
              {t("Start empty")}
            </Button>
          )}
        </div>
      </div>
    )
  }
  return <Editor track={track} initial={lines} onSaved={onSaved} />
}

/** The lines, and the one that gets the next time (null when all have one). */
type Step = { lines: EditorLine[]; cursor: number | null }

const stepFrom = (lines: EditorLine[]): Step => ({ lines, cursor: firstUntimed(lines) })

/** Where to play from for the line at the cursor: the line before it. A finished song starts over. */
function startOf({ lines, cursor }: Step) {
  if (cursor === null) return 0
  return Math.max(0, ...lines.slice(0, cursor).map((line) => line.time ?? 0))
}

function Editor({
  track,
  initial,
  onSaved,
}: {
  track: Track
  initial: EditorLine[]
  onSaved: () => void
}) {
  useLang()
  const { setTrackLyricsFile } = useLibrary()
  const [draft] = useState(() => loadDraft(track.id))
  const [step, setStep] = useState<Step>(() => stepFrom(draft ?? initial))
  const [past, setPast] = useState<Step[]>([])
  // what is in the text field, while it differs from the lines
  const [text, setText] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>(step.lines.length > 0 ? "timing" : "text")
  const [saving, setSaving] = useState(false)
  const player = useEditorAudio(track.id, startOf(step))
  const markRef = useRef<HTMLButtonElement>(null)

  const lines = text === null ? step.lines : mergeText(step.lines, text)
  const changed = !sameLines(lines, initial)
  const check = checkLines(lines)

  // Closing by accident, or a reload half way through a song, should not cost the work.
  const draftText = changed ? JSON.stringify(lines) : null
  useEffect(() => {
    saveDraft(track.id, draftText ? (JSON.parse(draftText) as EditorLine[]) : null)
  }, [track.id, draftText])

  function commit(next: Step) {
    setPast((steps) => [...steps.slice(1 - UNDO_LIMIT), step])
    setStep(next)
  }

  function undo() {
    const last = past[past.length - 1]
    if (!last) return
    setPast(past.slice(0, -1))
    setStep(last)
  }

  /** `line` is the one to go to, in the list and in the song. */
  function openTab(next: Tab, line?: number) {
    const current = lines === step.lines ? step : stepFrom(lines)
    const target = line === undefined ? current : { ...current, cursor: line }
    if (lines === step.lines) setStep(target)
    else commit(target)
    if (line !== undefined) player.song.seek(startOf(target))
    setText(null)
    setTab(next)
  }

  function startOver() {
    commit(stepFrom(initial))
    setText(null)
  }

  async function save() {
    const file = lyricsFile(lines)
    const error = lyricsFileError(file)
    if (error) {
      notify.error(t("These lyrics are too long"), t("A song can have up to 256 KB of lyrics."))
      return
    }
    setSaving(true)
    try {
      await setTrackLyricsFile(track.id, file)
      saveDraft(track.id, null)
      notify.success(t("Lyrics saved"))
      onSaved()
    } catch (cause) {
      notify.error(cause instanceof Error ? cause.message : t("Could not save the lyrics"))
      setSaving(false)
    }
  }

  const canSave = changed && (check.kind === "synced" || check.kind === "plain")

  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-3">
        <SegmentedControl
          aria-label={t("What to edit")}
          value={tab}
          onValueChange={(next) => next !== tab && openTab(next)}
          options={TABS.map((item) => ({ ...item, label: t(item.label) }))}
          disabled={saving}
        />
        {draft && changed ? (
          <p className="min-w-0 text-right text-xs text-muted-foreground">
            {t("From your draft.")}{" "}
            <button
              type="button"
              onClick={startOver}
              className="underline underline-offset-2 hover:no-underline"
            >
              {t("Start over")}
            </button>
          </p>
        ) : null}
      </div>

      {tab === "text" ? (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <Textarea
            {...(hasKeyboard() ? START : null)}
            aria-label={t("Lyrics")}
            aria-describedby="lyrics-editor-help"
            placeholder={t("Write or paste the lyrics,\none line per row")}
            spellCheck={false}
            disabled={saving}
            value={text ?? textOf(step.lines)}
            onChange={(event) => setText(event.target.value)}
            className="scrollbar-thin field-sizing-fixed min-h-0 flex-1 resize-none leading-relaxed"
          />
          <p id="lyrics-editor-help" className="shrink-0 text-xs text-muted-foreground">
            {t("Lines keep their time when you fix a word. You can also paste the text of an .lrc file.")}
          </p>
        </div>
      ) : (
        <TimingList
          step={step}
          audio={player.audio}
          fallbackDuration={track.duration}
          canUndo={past.length > 0}
          onUndo={undo}
          onPick={(index) => {
            setStep({ ...step, cursor: index })
            const { time } = step.lines[index]
            if (time !== null) player.song.seek(time)
          }}
          onChange={(next) => commit({ ...step, lines: next })}
          onWrite={() => openTab("text")}
        />
      )}

      <Transport
        player={player}
        fallbackDuration={track.duration}
        first={tab === "timing"}
        // Space should mark the next line, not press play a second time
        onPlay={() => markRef.current?.focus()}
      />
      {tab === "timing" && step.lines.length > 0 ? (
        <MarkButton
          buttonRef={markRef}
          step={step}
          player={player}
          onMark={(index, time) =>
            commit({ lines: setTime(step.lines, index, time), cursor: nextLine(step.lines, index) })
          }
          onUndo={undo}
        />
      ) : null}

      <DialogFooter className="shrink-0 flex-row items-center justify-between sm:justify-between">
        <CheckNote
          check={check}
          lines={lines}
          onShow={tab === "timing" && check.kind === "plain" ? null : (line) => openTab("timing", line)}
        />
        <Button type="button" disabled={!canSave || saving} onClick={() => void save()}>
          {saving ? t("Saving...") : t("Save")}
        </Button>
      </DialogFooter>
    </>
  )
}

/** What the lyrics still need before they can be saved, or what saving them will do. */
function CheckNote({
  check,
  lines,
  onShow,
}: {
  check: LyricsCheck
  lines: EditorLine[]
  onShow: ((line?: number) => void) | null
}) {
  useLang()
  const [note, action, line] =
    check.kind === "empty"
      ? [t("Write or paste the lyrics first.")]
      : check.kind === "plain"
        ? [t("Without times, the lyrics do not follow the music."), t("Add times")]
        : check.kind === "partial"
          ? [
              check.missing === 1 ? t("1 line still needs a time.") : t("{count} lines still need a time.", { count: check.missing }),
              t("Show"),
              check.line,
            ]
          : check.kind === "order"
            ? [t("“{line}” starts before the line above it.", { line: lines[check.line].text || t("Break") }), t("Show"), check.line]
            : [t("Every line has a time.")]
  return (
    <p role="status" className="min-w-0 text-xs text-muted-foreground">
      {note}
      {action && onShow ? (
        <>
          {" "}
          <button
            type="button"
            onClick={() => onShow(line as number | undefined)}
            className="font-medium text-foreground underline underline-offset-2 hover:no-underline"
          >
            {action}
          </button>
        </>
      ) : null}
    </p>
  )
}

function TimingList({
  step: { lines, cursor },
  audio,
  fallbackDuration,
  canUndo,
  onUndo,
  onPick,
  onChange,
  onWrite,
}: {
  step: Step
  audio: HTMLAudioElement
  fallbackDuration: number
  canUndo: boolean
  onUndo: () => void
  onPick: (index: number) => void
  onChange: (lines: EditorLine[]) => void
  onWrite: () => void
}) {
  useLang()
  const listRef = useRef<HTMLOListElement>(null)
  const [lineShift, setLineShift] = useState("0.1")
  const [allShift, setAllShift] = useState("0.5")
  const singing = useAudioValue(audio, (element) => lineAt(lines, element.currentTime))
  const playing = useAudioValue(audio, (element) => !element.paused)
  // an hour while nobody knows how long the song is
  const duration = useDuration(audio, fallbackDuration) || 3600

  // Follows the line to mark; while listening somewhere else in the song, the line being sung.
  const elsewhere = cursor === null || Math.abs(singing - cursor) > 1
  const target = playing && singing >= 0 && elsewhere ? singing : (cursor ?? Math.max(singing, 0))
  useEffect(() => {
    const list = listRef.current
    const row = list?.children[target] as HTMLElement | undefined
    if (!list || !row) return
    const top = row.offsetTop - list.scrollTop
    const margin = list.clientHeight / 4
    // a row in the middle stays put, so nothing moves under a finger for no reason
    if (top >= margin && top + row.clientHeight <= list.clientHeight - margin) return
    list.scrollTo({
      top: row.offsetTop - list.clientHeight / 2 + row.clientHeight / 2,
      behavior: "smooth",
    })
  }, [target])

  if (lines.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 rounded-lg border text-muted-foreground">
        <p>{t("There are no lines to time yet.")}</p>
        <Button variant="outline" size="sm" onClick={onWrite}>
          {t("Write the lyrics")}
        </Button>
      </div>
    )
  }

  const timed = lines.some((line) => line.time !== null)
  const early = startsTooEarly(lines)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          aria-label={t("Undo")}
          disabled={!canUndo}
          onClick={onUndo}
        >
          <Undo2 />
          <span className="max-[379px]:hidden">{t("Undo")}</span>
        </Button>
        {timed ? (
          <div className="flex items-center gap-2">
            <span className="text-xs whitespace-nowrap text-muted-foreground">{t("All lines")}</span>
            <ShiftControl
              label={t("Move all lines")}
              amount={allShift}
              onAmount={setAllShift}
              onShift={(seconds) => onChange(shiftTimes(lines, seconds))}
            />
          </div>
        ) : null}
      </div>
      <ol
        ref={listRef}
        aria-label={t("Lines")}
        className="scrollbar-thin relative min-h-0 flex-1 divide-y divide-border/60 overflow-y-auto rounded-lg border"
      >
        {lines.map((line, index) => {
          const picked = index === cursor
          return (
            <li key={index} className={cn(picked && "bg-primary/10")}>
              <button
                type="button"
                aria-pressed={picked}
                aria-current={index === singing ? "time" : undefined}
                onClick={() => onPick(index)}
                className={cn(
                  "flex w-full items-baseline gap-3 px-3 py-2 text-left leading-snug outline-none focus-visible:bg-muted",
                  !picked && "hover:bg-muted/60"
                )}
              >
                <span
                  className={cn(
                    "w-13 shrink-0 text-xs text-muted-foreground tabular-nums",
                    early[index] && "font-medium text-destructive"
                  )}
                >
                  {line.time === null ? "--:--" : preciseTime(line.time)}
                </span>
                <span
                  className={cn(
                    "min-w-0 [overflow-wrap:anywhere]",
                    !line.text && "text-muted-foreground",
                    index === singing && "font-semibold text-primary"
                  )}
                >
                  {line.text || (line.time === null ? t("Break (optional)") : t("Break"))}
                </span>
              </button>
              {picked ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pr-2 pb-2 pl-[4.75rem]">
                  <TimePicker
                    time={line.time}
                    duration={duration}
                    onChange={(time) => onChange(setTime(lines, index, time))}
                  />
                  {line.time !== null ? (
                    <div className="flex items-center gap-2">
                      <ShiftControl
                        label={t("Move this line")}
                        amount={lineShift}
                        onAmount={setLineShift}
                        onShift={(seconds) => onChange(setTime(lines, index, (line.time ?? 0) + seconds))}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => onChange(setTime(lines, index, null))}
                      >
                        {t("Remove time")}
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

const twoDigits = (value: number) => String(value).padStart(2, "0")

/** The time of the picked line in minutes, seconds and hundredths, never past the end of the song. */
function TimePicker({
  time,
  duration,
  onChange,
}: {
  time: number | null
  duration: number
  onChange: (time: number) => void
}) {
  useLang()
  const end = timeParts(duration)
  const { minutes, seconds, hundredths } = timeParts(time ?? 0)
  const inLastMinute = minutes >= end.minutes
  const parts = [
    { label: t("Minutes"), value: minutes, last: end.minutes, seconds: 60, show: String },
    { label: t("Seconds"), value: seconds, last: inLastMinute ? end.seconds : 59, seconds: 1, show: twoDigits },
    {
      label: t("Hundredths of a second"),
      value: hundredths,
      last: inLastMinute && seconds >= end.seconds ? end.hundredths : 99,
      seconds: 0.01,
      show: twoDigits,
    },
  ]
  return (
    <div role="group" aria-label={t("Time of this line")} className="flex items-center gap-0.5 text-xs">
      {parts.map(({ label, value, last, seconds: size, show }, at) => (
        <Fragment key={label}>
          {at > 0 ? <span className="text-muted-foreground">{at === 1 ? ":" : "."}</span> : null}
          <Select
            value={time === null ? null : value}
            onValueChange={(next: number | null) =>
              next !== null && onChange(Math.min(duration, (time ?? 0) + (next - value) * size))
            }
          >
            <SelectTrigger
              size="sm"
              aria-label={label}
              className="gap-0.5 bg-background pr-1 pl-1.5 text-xs tabular-nums data-[size=sm]:h-6 data-[size=sm]:rounded-md [&_svg]:size-3"
            >
              <SelectValue>{(picked: number | null) => (picked === null ? "--" : show(picked))}</SelectValue>
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false} className="max-h-56 min-w-16">
              <SelectGroup>
                {Array.from({ length: last + 1 }, (_, option) => (
                  <SelectItem key={option} value={option} className="tabular-nums">
                    {show(option)}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Fragment>
      ))}
    </div>
  )
}

/** Earlier or later, by the amount in between. */
function ShiftControl({
  label,
  amount,
  onAmount,
  onShift,
}: {
  label: string
  amount: string
  onAmount: (amount: string) => void
  onShift: (seconds: number) => void
}) {
  useLang()
  const seconds = parseSeconds(amount)
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon-xs"
        aria-label={t("{label} earlier", { label })}
        disabled={!seconds}
        onClick={() => seconds && onShift(-seconds)}
      >
        <Minus />
      </Button>
      <Input
        aria-label={t("{label} by seconds", { label })}
        inputMode="decimal"
        autoComplete="off"
        value={amount}
        aria-invalid={!seconds}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => onAmount(event.target.value)}
        className="h-6 w-11 rounded-md bg-background px-1 text-center text-xs tabular-nums md:text-xs"
      />
      <span className="text-xs text-muted-foreground">{t("s")}</span>
      <Button
        type="button"
        variant="outline"
        size="icon-xs"
        aria-label={t("{label} later", { label })}
        disabled={!seconds}
        onClick={() => seconds && onShift(seconds)}
      >
        <Plus />
      </Button>
    </div>
  )
}

type EditorPlayer = ReturnType<typeof useEditorAudio>

function Transport({
  player: { audio, song, failed, toggle },
  fallbackDuration,
  first,
  onPlay,
}: {
  player: EditorPlayer
  fallbackDuration: number
  /** Playing is the first thing to do here. */
  first: boolean
  onPlay: () => void
}) {
  useLang()
  const playing = useAudioValue(audio, (element) => !element.paused)
  const seconds = useAudioValue(audio, (element) => Math.floor(element.currentTime))
  const [rate, chooseRate] = useState(RATES[0])
  const duration = useDuration(audio, fallbackDuration)

  return (
    <div className="shrink-0">
      <div className="flex items-center gap-3">
        <Button
          {...(first ? START : null)}
          type="button"
          size="icon-lg"
          className="rounded-full"
          aria-label={playing ? t("Pause") : t("Play")}
          onClick={() => {
            if (!playing) onPlay()
            toggle()
          }}
        >
          {playing ? <Pause className="size-5" /> : <Play className="size-5" />}
        </Button>
        <div className="min-w-0 flex-1">
          <SeekSlider
            aria-label={t("Song position")}
            value={Math.min(seconds, duration)}
            max={duration}
            onValueChange={(next) => song.seek(next)}
          />
        </div>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {seconds > 0 ? formatDuration(seconds) : "0:00"} / {formatDuration(duration)}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-13 px-0 tabular-nums"
          aria-label={t("Speed {rate}×", { rate })}
          onClick={() => {
            const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length]
            chooseRate(next)
            song.setRate(next)
          }}
        >
          {rate}×
        </Button>
      </div>
      {failed ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {t("Could not load the song. Check your connection and press play again.")}
        </p>
      ) : null}
    </div>
  )
}

/** The one control that matters while the song plays: a press gives the next line the current time. */
function MarkButton({
  buttonRef,
  step: { lines, cursor },
  player: { audio, song, toggle },
  onMark,
  onUndo,
}: {
  buttonRef: RefObject<HTMLButtonElement | null>
  step: Step
  player: EditorPlayer
  onMark: (index: number, time: number) => void
  onUndo: () => void
}) {
  useLang()
  // before the song has started, every press would say 0:00
  const started = useAudioValue(audio, (element) => !element.paused || element.currentTime > 0)
  const ready = started && cursor !== null

  const mark = useCallback(() => {
    if (ready) onMark(cursor, audio.currentTime)
  }, [audio, cursor, onMark, ready])

  const handleKey = useRef<(event: KeyboardEvent) => void>(() => {})
  useEffect(() => {
    handleKey.current = (event) => {
      const target = event.target as Element | null
      const onMarkButton = buttonRef.current?.contains(target) ?? false
      const isPress = event.key === " " || event.key === "Enter"
      if (event.type === "keyup") {
        // Firefox still clicks a button when Space is released
        if (onMarkButton && event.key === " ") event.preventDefault()
        return
      }
      // the field for an amount keeps every key, also the one to undo
      if (targetOwnsKey({ key: "k" }, target)) return
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === "z") {
        event.preventDefault()
        onUndo()
      } else if (event.ctrlKey || event.metaKey || event.altKey) {
        return
      } else if (isPress && (onMarkButton || !targetOwnsKey({ key: " " }, target))) {
        event.preventDefault()
        // on the way down, not on release: the line starts when the key is hit
        if (!event.repeat) mark()
      } else if (event.key.toLowerCase() === "k") {
        if (!event.repeat) toggle()
      } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        // a closed dropdown has no use for these two
        if (targetOwnsKey(event, target) && !target?.closest("button")) return
        event.preventDefault()
        song.seek(audio.currentTime + (event.key === "ArrowLeft" ? -JUMP_SECONDS : JUMP_SECONDS))
      }
    }
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKey.current(event)
    // on the way down to the target: the dialog keeps arrow keys from coming back up
    document.addEventListener("keydown", listener, true)
    document.addEventListener("keyup", listener, true)
    return () => {
      document.removeEventListener("keydown", listener, true)
      document.removeEventListener("keyup", listener, true)
    }
  }, [])

  const line = cursor === null ? null : lines[cursor].text || t("Break")
  return (
    <div className="shrink-0 space-y-1.5">
      <Button
        ref={buttonRef}
        type="button"
        focusableWhenDisabled
        disabled={!ready}
        className="h-14 w-full touch-manipulation flex-col gap-0 aria-disabled:pointer-events-none aria-disabled:opacity-60"
        onPointerDown={(event) => event.button === 0 && mark()}
        // a click without a pointer comes from a screen reader; the others were handled above
        onClick={(event) => event.detail === 0 && mark()}
      >
        {line === null ? (
          <span>{t("Tap a line to change its time")}</span>
        ) : !started ? (
          <span>{t("Press play, then mark each line")}</span>
        ) : (
          <>
            <span className="text-xs font-normal opacity-90">{t("This line starts now")}</span>
            <span className="max-w-full truncate px-2 text-base">{line}</span>
          </>
        )}
      </Button>
      <p className="hidden text-center text-xs text-muted-foreground pointer-fine:block">
        {tNodes("Space marks the line, K plays or pauses, {left} and {right} jump {count} seconds.", {
          left: <ArrowLeft role="img" aria-label={t("left arrow")} className="inline size-3.5 align-[-0.2em]" />,
          right: <ArrowRight role="img" aria-label={t("right arrow")} className="inline size-3.5 align-[-0.2em]" />,
          count: JUMP_SECONDS,
        })}
      </p>
    </div>
  )
}
