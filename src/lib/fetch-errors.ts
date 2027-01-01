import { t } from "@/lib/i18n"

/** Friendlier text for the known `/audio/fetch` and save errors; unknown messages pass through. */
export function friendlyImportError(message: string) {
  if (/host is not allowed/i.test(message)) return t("That website isn't supported.")
  if (/fetch timed out/i.test(message) || /took too long/i.test(message))
    return t("Fetching took too long. Try something shorter or try again later.")
  if (/youtube is refusing/i.test(message))
    return t("YouTube is blocking our server right now. Try later, or upload the file.")
  if (/video is not available/i.test(message))
    return t("That video isn't available. Upload the file instead.")
  if (/not found on youtube/i.test(message))
    return t("Couldn't find that song on YouTube. Upload the file instead.")
  if (/link is not supported/i.test(message)) return t("That link isn't supported. Upload the file instead.")
  // The reason is unknown, so the link is not to blame.
  if (/unable to fetch from the provided url/i.test(message))
    return t("Couldn't get that audio. Try later, or upload the file.")
  return message
}

export function isTempAudioExpired(message: string) {
  return /temporary audio not found/i.test(message)
}
