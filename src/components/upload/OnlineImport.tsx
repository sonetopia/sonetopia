import { useEffect, useState, type FormEvent } from "react"
import { useNavigate } from "react-router-dom"
import { Download, Link2, ListMusic, LoaderCircle, Search, X } from "lucide-react"
import { fetchAudioByUrl, type AudioSearchResult } from "@/api/audio"
import { getStorageUsage } from "@/api/auth"
import { previewPlaylist, type PlaylistPreview } from "@/api/playlist-imports"
import { PlaylistImportDialog } from "@/components/playlist/PlaylistImportDialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { notify } from "@/components/ui/notification-toast"
import { useAuth } from "@/lib/auth"
import { SONG_SEARCH_DEBOUNCE_MS, isSearchable } from "@/lib/search-input"
import { useLibrary } from "@/lib/library"
import { usePlaylistImports } from "@/lib/playlist-imports"
import { isPlaylistLink } from "@/lib/playlist-selection"
import { storageQuotaError, type StorageUsage } from "@/lib/storage"
import { SearchResults } from "@/components/upload/SearchResults"
import { useAudioSearch } from "@/lib/audio-search"
import { friendlyImportError } from "@/lib/fetch-errors"
import { saveImportTime, usualImportTime } from "@/lib/import-times"
import { t, tNodes, useLang } from "@/lib/i18n"

const URL_LIKE = /^https?:\/\//i
const TOAST_LABEL_MAX = 48

function urlError(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === "http:" || url.protocol === "https:"
      ? null
      : t("Only HTTP and HTTPS URLs are supported.")
  } catch {
    return t("Enter a valid URL.")
  }
}

function ellipsize(text: string, max = TOAST_LABEL_MAX) {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

/** "youtube.com/watch?v=…" instead of the full link, so the toast stays one short line. */
function shortLink(value: string) {
  try {
    const url = new URL(value)
    return ellipsize(`${url.hostname.replace(/^www\./, "")}${url.pathname}${url.search}`)
  } catch {
    return ellipsize(value)
  }
}

export function OnlineImport() {
  useLang()
  const { addFetchedUpload } = useLibrary()
  const { user } = useAuth()
  const navigate = useNavigate()

  const [input, setInput] = useState("")
  const [withThumbnail, setWithThumbnail] = useState(true)
  const { state: searchState, search, loadMore, retry, reset, markInLibrary } = useAudioSearch()
  const submittedQuery = searchState.query
  // Imports run behind toasts, several at once; the page stays usable and the import still
  // completes if the user navigates away.
  const [pendingUrls, setPendingUrls] = useState<ReadonlySet<string>>(new Set())

  const { running, start } = usePlaylistImports()
  const [readingPlaylist, setReadingPlaylist] = useState(false)
  const [playlist, setPlaylist] = useState<{
    preview: PlaylistPreview
    usage: StorageUsage | null
  } | null>(null)

  const trimmed = input.trim()
  const isLink = URL_LIKE.test(trimmed)
  const isPlaylist = isLink && isPlaylistLink(trimmed)

  function setPending(url: string, pending: boolean) {
    setPendingUrls((prev) => {
      const next = new Set(prev)
      if (pending) next.add(url)
      else next.delete(url)
      return next
    })
  }

  // Results follow the typing; a pause is what sends the request. Links are never searched.
  useEffect(() => {
    const query = input.trim()
    if (!query) {
      reset()
      return
    }
    if (URL_LIKE.test(query) || !isSearchable(query) || query === submittedQuery) return
    const timer = window.setTimeout(() => search(query), SONG_SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [input, submittedQuery, search, reset])

  function clearInput() {
    setInput("")
    reset()
  }

  /** Fetch and save straight to the library; details can be edited there later. */
  async function importToLibrary(url: string, fallbackTitle?: string) {
    const startedAt = performance.now()
    const audio = await fetchAudioByUrl(url, withThumbnail)

    if (user) {
      const usage = await getStorageUsage({ notifyUnauthorized: false }).catch(() => null)
      const quotaError = usage
        ? storageQuotaError(usage, (audio.fileSize ?? 0) + (audio.coverFileSize ?? 0))
        : null
      if (quotaError) throw new Error(quotaError)
    }

    const title = audio.title?.trim() || fallbackTitle?.trim() || t("Untitled")
    const audioId = await addFetchedUpload({
      tempId: audio.tempId,
      title,
      artist: audio.author?.trim() ?? "",
      kind: "music",
      album: audio.album?.trim() || undefined,
      year: audio.year ?? undefined,
    })
    markInLibrary(url, audioId)
    saveImportTime(performance.now() - startedAt)
    return { audioId, title }
  }

  function startImport(url: string, label: string, fallbackTitle?: string) {
    if (pendingUrls.has(url)) return
    const error = urlError(url)
    if (error) {
      notify.error(error)
      return
    }

    setPending(url, true)
    notify
      .promise(importToLibrary(url, fallbackTitle), {
        loading: {
          title: t("Adding to your library…"),
          description: label,
          usualTime: usualImportTime(),
        },
        success: ({ audioId, title }) => ({
          title: t("Added to your library"),
          description: ellipsize(title),
          action: {
            children: t("View"),
            onClick: () => navigate(`/library?audio=${encodeURIComponent(audioId)}`),
          },
        }),
        error: (cause) => ({
          title: friendlyImportError(
            cause instanceof Error ? cause.message : t("Could not import from the provided URL")
          ),
          description: label,
        }),
      })
      .catch(() => {
        // the toast already reports the failure
      })
      .finally(() => setPending(url, false))
  }

  async function openPlaylist(url: string) {
    if (running) {
      notify.error(t("Another playlist is still being imported"))
      return
    }
    setReadingPlaylist(true)
    try {
      const [preview, usage] = await Promise.all([
        previewPlaylist(url),
        getStorageUsage({ notifyUnauthorized: false }).catch(() => null),
      ])
      setPlaylist({ preview, usage })
    } catch (cause) {
      notify.error(cause instanceof Error ? cause.message : t("Could not read that playlist"))
    } finally {
      setReadingPlaylist(false)
    }
  }

  async function importPlaylist(songs: PlaylistPreview["songs"]) {
    if (!playlist) return
    const { source, title } = playlist.preview
    try {
      const started = await start({ source, title, songs, withThumbnail })
      setPlaylist(null)
      setInput("")
      navigate(`/playlists/${encodeURIComponent(started.playlistId)}`)
    } catch (cause) {
      notify.error(cause instanceof Error ? cause.message : t("Could not start the import"))
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!trimmed) return
    if (isPlaylist) {
      void openPlaylist(trimmed)
    } else if (isLink) {
      startImport(trimmed, shortLink(trimmed))
      setInput("")
    } else {
      search(trimmed)
    }
  }

  return (
    <section className="rounded-xl border bg-card">
      <form className="flex flex-col gap-3 p-4" onSubmit={handleSubmit}>
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium">{t("Search or paste a link")}</p>
          <p className="text-xs text-muted-foreground">
            {tNodes("Find a song by name, or paste a link to a song or a YouTube or Spotify playlist. Powered by {tool}; some sites may not be supported.", {
              tool: (
                <a
                  href="https://github.com/yt-dlp/yt-dlp"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-foreground underline hover:no-underline"
                >
                  yt-dlp
                </a>
              ),
            })}
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            {isLink ? (
              <Link2 className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            ) : (
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            )}
            <Input
              type="text"
              inputMode="search"
              enterKeyHint={isLink ? "go" : "search"}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={2048}
              aria-label={t("Search for audio or paste a link")}
              placeholder={t("Song, artist, or https://…")}
              value={input}
              className="pr-9 pl-9"
              onChange={(event) => setInput(event.target.value)}
            />
            {input ? (
              <button
                type="button"
                aria-label={t("Clear")}
                onClick={clearInput}
                className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            ) : null}
          </div>
          <Button
            type="submit"
            disabled={
              trimmed.length === 0 ||
              readingPlaylist ||
              (!isLink && searchState.status === "loading" && trimmed === submittedQuery)
            }
          >
            {readingPlaylist ? (
              <LoaderCircle className="animate-spin" />
            ) : isPlaylist ? (
              <ListMusic />
            ) : isLink ? (
              <Download />
            ) : (
              <Search />
            )}
            {isPlaylist
              ? t("Choose songs")
              : isLink
                ? t("Add to library")
                : searchState.status === "loading"
                  ? t("Searching...")
                  : t("Search")}
          </Button>
        </div>

        <Field orientation="horizontal">
          <Checkbox
            id="online-import-thumbnail"
            checked={withThumbnail}
            onCheckedChange={(checked) => setWithThumbnail(checked === true)}
          />
          <FieldLabel htmlFor="online-import-thumbnail" className="font-normal">
            {t("Use thumbnail as cover")}
          </FieldLabel>
        </Field>
      </form>

      <SearchResults
        state={searchState}
        pendingUrls={pendingUrls}
        onImport={(item: AudioSearchResult) => {
          const title = item.title?.trim()
          startImport(item.url, title ? ellipsize(title) : shortLink(item.url), title)
        }}
        onLoadMore={loadMore}
        onRetry={retry}
      />

      {playlist ? (
        <PlaylistImportDialog
          preview={playlist.preview}
          usage={playlist.usage}
          onClose={() => setPlaylist(null)}
          onImport={importPlaylist}
        />
      ) : null}
    </section>
  )
}
