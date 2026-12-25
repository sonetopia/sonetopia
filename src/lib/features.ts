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
