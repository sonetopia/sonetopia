import { ChevronDown } from "lucide-react"
import { MAX_LYRICS_BYTES } from "@/lib/storage"
import { t, tNodes, useLang } from "@/lib/i18n"

const code = (text: string) => <code className="font-mono">{text}</code>

/** How to write a lyrics file, shown next to every place that accepts one. */
export function LyricsFileHelp({ className }: { className?: string }) {
  useLang()
  return (
    <details className={`group min-w-0 max-w-full rounded-lg border bg-muted/30 text-xs ${className ?? ""}`}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 font-medium select-none">
        {t("How do I make synced lyrics?")}
        <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
      </summary>
      <div className="min-w-0 space-y-2 border-t px-3 py-2.5 leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
        <p>
          {t("The easy way is in the app: play the song, open its lyrics, choose Edit, and press a button each time a line starts. You can also make the file yourself.")}
        </p>
        <p>
          {tNodes("Synced lyrics are a plain text file saved as {ext}. Every line starts with the time it is sung, written as {format}:", {
            ext: code(".lrc"),
            format: code(t("[minutes:seconds.hundredths]")),
          })}
        </p>
        <pre className="scrollbar-thin max-w-full overflow-x-auto rounded-md bg-background px-3 py-2 font-mono text-[11px] leading-relaxed text-foreground">
          {t("[00:12.00] First line\n[00:17.50] Second line\n[00:23.00] And so on")}
        </pre>
        <ol className="list-decimal space-y-1 pl-4">
          <li>{t("Open any text editor and type the lyrics, one line per row.")}</li>
          <li>
            {t("Play the song and put the time each line begins in front of it. A little early beats a little late.")}
          </li>
          <li>
            {tNodes("Save it as UTF-8 with the name ending in {ext} and add it here.", { ext: code(".lrc") })}
          </li>
        </ol>
        <p>
          {tNodes("A line can carry several times, {example}, and tags like {tag} are ignored. Leave the times out (or use a {ext} file) and the lyrics show as plain text that does not follow the music.", {
            example: code("[00:20.00][01:05.00] Chorus"),
            tag: code("[ar:Artist]"),
            ext: code(".txt"),
          })}
        </p>
        <p>
          {t("Up to {size} KB. It counts toward your storage and is used instead of lyrics found on LRCLIB.", {
            size: MAX_LYRICS_BYTES / 1024,
          })}
        </p>
      </div>
    </details>
  )
}
