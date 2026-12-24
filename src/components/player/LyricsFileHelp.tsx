import { ChevronDown } from "lucide-react"
import { MAX_LYRICS_BYTES } from "@/lib/storage"

const EXAMPLE = `[00:12.00] First line
[00:17.50] Second line
[00:23.00] And so on`

/** How to write a lyrics file, shown next to every place that accepts one. */
export function LyricsFileHelp({ className }: { className?: string }) {
  return (
    <details className={`group min-w-0 max-w-full rounded-lg border bg-muted/30 text-xs ${className ?? ""}`}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 font-medium select-none">
        How do I make synced lyrics?
        <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
      </summary>
      <div className="min-w-0 space-y-2 border-t px-3 py-2.5 leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
        <p>
          The easy way is in the app: play the song, open its lyrics, choose Edit, and press a button
          each time a line starts. You can also make the file yourself.
        </p>
        <p>
          Synced lyrics are a plain text file saved as <code className="font-mono">.lrc</code>. Every
          line starts with the time it is sung, written as{" "}
          <code className="font-mono">[minutes:seconds.hundredths]</code>:
        </p>
        <pre className="scrollbar-thin max-w-full overflow-x-auto rounded-md bg-background px-3 py-2 font-mono text-[11px] leading-relaxed text-foreground">
          {EXAMPLE}
        </pre>
        <ol className="list-decimal space-y-1 pl-4">
          <li>Open any text editor and type the lyrics, one line per row.</li>
          <li>
            Play the song and put the time each line begins in front of it. A little early beats a
            little late.
          </li>
          <li>
            Save it as UTF-8 with the name ending in <code className="font-mono">.lrc</code> and add
            it here.
          </li>
        </ol>
        <p>
          A line can carry several times, <code className="font-mono">[00:20.00][01:05.00] Chorus</code>
          , and tags like <code className="font-mono">[ar:Artist]</code> are ignored. Leave the times
          out (or use a <code className="font-mono">.txt</code> file) and the lyrics show as plain
          text that does not follow the music.
        </p>
        <p>
          Up to {MAX_LYRICS_BYTES / 1024} KB. It counts toward your storage and is used instead of
          lyrics found on LRCLIB.
        </p>
      </div>
    </details>
  )
}
