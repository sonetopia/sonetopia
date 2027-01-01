import { useMemo } from "react"
import { Link } from "react-router-dom"
import { ArrowRight, Info, LogIn, Plus } from "lucide-react"
import { useAuthDialog } from "@/components/auth/AuthDialog"
import { Button } from "@/components/ui/button"
import { SectionHeader } from "@/components/shared"
import { PlaylistList } from "@/components/playlist/PlaylistList"
import { PlaylistForm } from "@/components/playlist/PlaylistForm"
import { QuickPicksList } from "@/components/dashboard/QuickPicksList"
import { useAuth } from "@/lib/auth"
import { useLibrary } from "@/lib/library"
import { ABOUT_PAGE } from "@/lib/page-meta"
import { shuffleWithFirst } from "@/lib/playback"
import { t, useLang } from "@/lib/i18n"

const QUICK_PICK_COUNT = 6

export function DashboardPage() {
  useLang()
  const { tracks, playlists, createPlaylist } = useLibrary()
  const { user } = useAuth()
  const { openAuth } = useAuthDialog()

  // reshuffled whenever the library changes, stable across re-renders
  const quickPicks = useMemo(
    () => shuffleWithFirst(tracks, -1).slice(0, QUICK_PICK_COUNT),
    [tracks]
  )

  const signInAction = (
    <div className="flex items-center gap-2">
      <Button onClick={() => openAuth("sign-in")}>
        <LogIn />
        {t("Sign in")}
      </Button>
      <Button variant="outline" render={<Link to={ABOUT_PAGE.path} />}>
        <Info />
        {t("About Sonetopia")}
      </Button>
    </div>
  )

  return (
    <div className="space-y-8">
      <h1 className="sr-only">{t("Sonetopia — Your Private Audio Library")}</h1>
      <section className="space-y-3">
        <SectionHeader title={t("Your playlists")}>
          <Button variant="ghost" size="sm" render={<Link to="/library" />}>
            {t("Explore library")}
            <ArrowRight />
          </Button>
        </SectionHeader>
        <PlaylistList
          layout="rail"
          playlists={playlists}
          emptyAction={
            user ? (
              <PlaylistForm
                submitLabel={t("Create playlist")}
                onSubmit={async (values) => {
                  await createPlaylist(values)
                }}
                trigger={
                  <Button variant="outline">
                    <Plus />
                    {t("New playlist")}
                  </Button>
                }
              />
            ) : (
              signInAction
            )
          }
        />
      </section>

      <section className="space-y-3">
        <SectionHeader title={t("Quick picks")}>
          <Button variant="ghost" size="sm" render={<Link to="/upload" />}>
            {t("Upload new audio")}
            <ArrowRight />
          </Button>
        </SectionHeader>
        <QuickPicksList
          tracks={quickPicks}
          emptyAction={
            user ? <Button render={<Link to="/upload" />}>{t("Upload audio")}</Button> : signInAction
          }
          emptyTitle={user ? undefined : t("Sign in to see your quick picks")}
          emptyDescription={
            user ? undefined : t("Your library stays private and appears here after you sign in.")
          }
        />
      </section>
    </div>
  )
}
