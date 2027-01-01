import { useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { ChevronLeft, ChevronRight, HardDriveUpload, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { PageHeader } from "@/components/shared"
import { TrackActions } from "@/components/track/TrackActions"
import { TrackList } from "@/components/track/TrackList"
import { TrackFilters, type KindFilter, type SortKey } from "@/components/library/TrackFilters"
import { usePlayer } from "@/components/player/PlayerProvider"
import { artistName, useLibrary } from "@/lib/library"
import { withLibraryTail } from "@/lib/playback"
import { t, useLang } from "@/lib/i18n"

const PAGE_SIZES = [10, 20, 50, 100]
const PAGE_SIZE_ITEMS = PAGE_SIZES.map((size) => ({ value: String(size), label: String(size) }))

export function LibraryPage() {
  const lang = useLang()
  const { tracks, loading, error } = useLibrary()
  const { playTracks } = usePlayer()
  const [searchParams, setSearchParams] = useSearchParams()
  const focusedId = searchParams.get("audio")
  // `?q=` lets other pages (e.g. an artist on the dashboard) open the library already searching
  const [query, setQuery] = useState(() => searchParams.get("q") ?? "")
  const [kind, setKind] = useState<KindFilter>("all")
  const [sort, setSort] = useState<SortKey>("recent")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    const result = tracks.filter((track) => {
      if (focusedId && track.id !== focusedId) return false
      if (kind !== "all" && track.kind !== kind) return false
      if (!keyword) return true
      return [track.title, artistName(track.artist), track.album].some((value) =>
        value.toLowerCase().includes(keyword)
      )
    })

    switch (sort) {
      case "title":
        return result.sort((a, b) => a.title.localeCompare(b.title))
      case "artist":
        return result.sort((a, b) => a.artist.localeCompare(b.artist))
      case "duration":
        return result.sort((a, b) => b.duration - a.duration)
      default:
        return result.sort((a, b) => b.addedAt.localeCompare(a.addedAt))
    }
    // `lang` changes what a missing artist is called
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracks, query, kind, sort, focusedId, lang])

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageTracks = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filtered.slice(start, start + pageSize)
  }, [filtered, currentPage, pageSize])

  function updateQuery(value: string) {
    setQuery(value)
    setPage(1)
  }

  const uploadButton = (
    <Button render={<Link to="/upload" />}>
      <HardDriveUpload />
      {t("Upload audio")}
    </Button>
  )

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("Library")}
      >
        {uploadButton}
      </PageHeader>

      {focusedId ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-sm">
          <span className="text-muted-foreground">{t("Showing the audio you selected.")}</span>
          <Button variant="ghost" size="sm" onClick={() => setSearchParams({}, { replace: true })}>
            <X />
            {t("Show all")}
          </Button>
        </div>
      ) : null}

      <TrackFilters
        query={query}
        onQueryChange={updateQuery}
        kind={kind}
        onKindChange={(value) => {
          setKind(value)
          setPage(1)
        }}
        sort={sort}
        onSortChange={(value) => {
          setSort(value)
          setPage(1)
        }}
        resultCount={filtered.length}
      />

      <TrackList
        tracks={pageTracks}
        onPlay={(_, index) =>
          playTracks(withLibraryTail(filtered, tracks), (currentPage - 1) * pageSize + index)
        }
        onSearch={updateQuery}
        rowActions={(track) => <TrackActions track={track} />}
        emptyTitle={loading ? t("Loading audio") : error ? t("Could not load your library") : t("No matching audio")}
        emptyDescription={loading ? t("Fetching audio from the server.") : (error ?? t("Try a different keyword or clear the filters."))}
        emptyAction={loading ? null : tracks.length === 0 ? uploadButton : null}
      />

      {filtered.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{t("Show")}</span>
            <Select
              items={PAGE_SIZE_ITEMS}
              value={String(pageSize)}
              onValueChange={(value) => {
                setPageSize(Number(value))
                setPage(1)
              }}
            >
              <SelectTrigger size="sm" aria-label={t("Items per page")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="start">
                <SelectGroup>
                  {PAGE_SIZE_ITEMS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <span>{t("per page")}</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{t("Page {page} of {total}", { page: currentPage, total: pageCount })}</span>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label={t("Previous page")}
              disabled={currentPage <= 1}
              onClick={() => setPage(currentPage - 1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label={t("Next page")}
              disabled={currentPage >= pageCount}
              onClick={() => setPage(currentPage + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}