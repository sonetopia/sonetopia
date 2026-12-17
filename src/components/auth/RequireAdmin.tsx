import type { ReactNode } from "react"
import { Navigate } from "react-router-dom"
import { useAuth } from "@/lib/auth"

/**
 * Renders its children for administrators only; everyone else (guests included) is sent home.
 * This only gates the UI: anything that must stay secret has to be enforced by the API.
 */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return null
  if (!user?.isAdmin) return <Navigate to="/" replace />
  return children
}
