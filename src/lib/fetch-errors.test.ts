import { describe, expect, it } from "vitest"
import { friendlyImportError, isTempAudioExpired } from "@/lib/fetch-errors"

describe("friendlyImportError", () => {
  it.each([
    ["URL host is not allowed", "That website isn't supported."],
    ["Audio fetch timed out", "Fetching took too long. Try something shorter or try again later."],
    [
      "YouTube is refusing this server right now",
      "YouTube is blocking our server right now. Try later, or upload the file.",
    ],
    [
      "This video is not available",
      "That video isn't available. Upload the file instead.",
    ],
    [
      "This song was not found on YouTube",
      "Couldn't find that song on YouTube. Upload the file instead.",
    ],
    ["This link is not supported", "That link isn't supported. Upload the file instead."],
    ["Unable to fetch from the provided URL", "Couldn't get that audio. Try later, or upload the file."],
  ])("maps %s", (input, expected) => expect(friendlyImportError(input)).toBe(expected))

  it("passes size, duration and protocol errors through unchanged", () => {
    for (const message of [
      "Audio file must not exceed 100 MiB",
      "Audio duration must not exceed 240 minutes",
      "Only HTTP and HTTPS URLs are supported",
      "This song does not exist on Spotify",
      "Spotify could not be read right now",
    ]) {
      expect(friendlyImportError(message)).toBe(message)
    }
  })

  it("detects an expired temporary audio", () => {
    expect(isTempAudioExpired("Temporary audio not found")).toBe(true)
    expect(isTempAudioExpired("Title is required")).toBe(false)
  })
})
