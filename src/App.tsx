import { lazy, Suspense, type ReactNode } from "react"
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom"
import { AuthDialogProvider } from "@/components/auth/AuthDialog"
import { InstallHelpDialog } from "@/components/install/InstallApp"
import { GlobalShortcuts } from "@/components/shortcuts/GlobalShortcuts"
import { ShortcutsDialogProvider } from "@/components/shortcuts/ShortcutsDialog"
import { SupportDialogProvider } from "@/components/support/SupportDialog"
import { AppShell } from "@/components/layout/AppShell"
import { PublicShell } from "@/components/layout/PublicShell"
import { NowPlayingView } from "@/components/player/NowPlayingView"
import { FloatingLyricsProvider } from "@/components/player/FloatingLyrics"
import { PlayerProvider } from "@/components/player/PlayerProvider"
import { TooltipProvider } from "@/components/ui/tooltip"
import { NotificationToast } from "@/components/ui/notification-toast"
import { AccountPage } from "@/pages/AccountPage"
import { DashboardPage } from "@/pages/DashboardPage"
import { GithubCallbackPage } from "@/pages/GithubCallbackPage"
import { LandingPage } from "@/pages/LandingPage"
import { LibraryPage } from "@/pages/LibraryPage"
import { NotFoundPage } from "@/pages/NotFoundPage"
import { PlaylistDetailPage } from "@/pages/PlaylistDetailPage"
import { QueuePage } from "@/pages/QueuePage"
import { UploadPage } from "@/pages/UploadPage"
import { ExportsPage } from "@/pages/ExportsPage"
import { RequireAdmin, RequireVideoExport } from "@/components/auth/RequireAdmin"
import { ResetPasswordPage } from "@/pages/ResetPasswordPage"
import { VerifyEmailPage } from "@/pages/VerifyEmailPage"
import { AuthProvider, useAuth } from "@/lib/auth"
import { LibraryProvider } from "@/lib/library"
import { PlaylistImportsProvider } from "@/lib/playlist-imports"
import { NOW_PLAYING_PATH } from "@/lib/routes"

// Admin-only and heavy (canvas renderer + video encoder), so it stays out of the main bundle
const PromoStudioPage = lazy(() =>
  import("@/pages/PromoStudioPage").then((m) => ({ default: m.PromoStudioPage }))
)

function SessionProviders({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  return <LibraryProvider key={user?.id ?? "guest"}>{children}</LibraryProvider>
}

function App() {
  return (
    <NotificationToast>
      <AuthProvider>
        <AuthDialogProvider>
          <SupportDialogProvider>
          <ShortcutsDialogProvider>
          <SessionProviders>
            <PlayerProvider>
              <TooltipProvider>
                <FloatingLyricsProvider>
                <BrowserRouter>
                  <PlaylistImportsProvider>
                  <GlobalShortcuts />
                  <Routes>
                    <Route element={<PublicShell />}>
                      <Route path="/about" element={<LandingPage />} />
                      <Route path="/auth/github/callback" element={<GithubCallbackPage />} />
                      <Route path="/verify-email" element={<VerifyEmailPage />} />
                      <Route path="/reset-password" element={<ResetPasswordPage />} />
                    </Route>

                    <Route element={<AppShell />}>
                      <Route path="/" element={<DashboardPage />} />
                      <Route path="/dashboard" element={<Navigate to="/" replace />} />
                      <Route path="/login" element={<Navigate to="/" replace />} />
                      <Route path="/register" element={<Navigate to="/" replace />} />
                      <Route path="/account" element={<AccountPage />} />
                      <Route path="/library" element={<LibraryPage />} />
                      <Route path="/playlists/:id" element={<PlaylistDetailPage />} />
                      <Route path="/queue" element={<QueuePage />} />
                      <Route path="/upload" element={<UploadPage />} />
                      <Route
                        path="/exports"
                        element={
                          <RequireVideoExport>
                            <ExportsPage />
                          </RequireVideoExport>
                        }
                      />
                      <Route
                        path="/promo-studio"
                        element={
                          <RequireAdmin>
                            <Suspense fallback={null}>
                              <PromoStudioPage />
                            </Suspense>
                          </RequireAdmin>
                        }
                      />
                    </Route>

                    {/* Full-screen player: no sidebar or mini bar, audio keeps playing underneath */}
                    <Route path={NOW_PLAYING_PATH} element={<NowPlayingView />} />

                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                  </PlaylistImportsProvider>
                </BrowserRouter>
                </FloatingLyricsProvider>
              </TooltipProvider>
            </PlayerProvider>
          </SessionProviders>
            <InstallHelpDialog />
          </ShortcutsDialogProvider>
          </SupportDialogProvider>
        </AuthDialogProvider>
      </AuthProvider>
    </NotificationToast>
  )
}

export default App
