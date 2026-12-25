import type { ReactNode } from "react"
import { Navigate } from "react-router-dom"
import { useAuth } from "@/lib/auth"
import { canExportVideo } from "@/lib/features"
import type { AuthUser } from "@/lib/session"

type GateProps = { children: ReactNode }

/**
 * Renders its children for whoever is allowed; everyone else (guests included) is sent home.
 * This only gates the UI: anything that must stay secret has to be enforced by the API.
 */
function Gate({ allows, children }: GateProps & { allows: (user: AuthUser | undefined) => boolean }) {
  const { user, loading } = useAuth()
  if (loading) return null
  if (!allows(user)) return <Navigate to="/" replace />
  return children
}

export function RequireAdmin({ children }: GateProps) {
  return <Gate allows={(user) => Boolean(user?.isAdmin)}>{children}</Gate>
}

export function RequireVideoExport({ children }: GateProps) {
  return <Gate allows={canExportVideo}>{children}</Gate>
}
