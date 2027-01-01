import type { AuthUser } from "@/lib/session"

/**
 * Whether everyone may turn lyrics into a video. `VITE_VIDEO_EXPORT` in `.env` decides; anything
 * but `everyone` keeps it to administrators, so a typing mistake never opens it up.
 */
export function videoExportForEveryone() {
  const setting = import.meta.env.VITE_VIDEO_EXPORT as string | undefined
  return setting?.trim().toLowerCase() === "everyone"
}

export function canExportVideo(user: Pick<AuthUser, "isAdmin"> | null | undefined) {
  return Boolean(user?.isAdmin) || videoExportForEveryone()
}

/**
 * Whether administrators see the promo studio in the sidebar: only with `VITE_PROMO_STUDIO=show`.
 * Its page keeps working for them by URL either way.
 */
export function promoStudioInMenu() {
  const setting = import.meta.env.VITE_PROMO_STUDIO as string | undefined
  return setting?.trim().toLowerCase() === "show"
}
