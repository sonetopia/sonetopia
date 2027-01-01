import { act, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { setLang, t, tNodes, useLang } from "@/lib/i18n"
import { id } from "@/lib/i18n/id"
import { errorCode, serverErrorText } from "@/lib/i18n/server-errors"

beforeEach(() => setLang("en"))
afterEach(() => setLang("en"))

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()

describe("translations", () => {
  it("keep every placeholder", () => {
    for (const [english, indonesian] of Object.entries(id)) {
      expect(placeholders(indonesian), english).toEqual(placeholders(english))
    }
  })

  it("switch at runtime and re-render", () => {
    function Sample() {
      useLang()
      return <p>{t("{count} songs", { count: 3 })}</p>
    }
    render(<Sample />)
    expect(screen.getByText("3 songs")).toBeTruthy()
    act(() => setLang("id"))
    expect(screen.getByText("3 lagu")).toBeTruthy()
    expect(document.documentElement.lang).toBe("id")
    expect(localStorage.getItem("sonetopia:lang")).toBe("id")
  })

  it("put elements inside a sentence", () => {
    const { container } = render(<p>{tNodes("Type {email} to confirm.", { email: <b>a@b.c</b> })}</p>)
    expect(container.innerHTML).toBe("<p>Type <b>a@b.c</b> to confirm.</p>")
  })

  it("follow the browser until a language is chosen", async () => {
    localStorage.clear()
    vi.resetModules()
    vi.spyOn(navigator, "language", "get").mockReturnValue("id-ID")
    expect((await import("@/lib/i18n")).getLang()).toBe("id")
    vi.restoreAllMocks()
  })
})

describe("API errors", () => {
  it("keep the API's message in English", () =>
    expect(serverErrorText("USERNAME_TAKEN", "Username already exists")).toBe("Username already exists"))

  it("are translated by code, with the number from the message", () => {
    setLang("id")
    expect(serverErrorText("USERNAME_TAKEN", "Username already exists")).toBe("Username itu sudah dipakai.")
    expect(
      serverErrorText("EMAIL_COOLDOWN", "Please wait 42 seconds before requesting another reset email")
    ).toBe("Tunggu 42 detik sebelum meminta email lagi.")
    expect(serverErrorText("AUDIO_TOO_LARGE", "Audio file must not exceed 100 MiB")).toBe(
      "File audio tidak boleh lebih dari 100 MiB."
    )
    expect(serverErrorText("SOMETHING_NEW", "New problem")).toBe("New problem")
  })

  it("recognise old API versions by their text", () => {
    expect(errorCode(undefined, "Registration is closed: full")).toBe("REGISTRATION_CLOSED")
    expect(errorCode("EMAIL_TAKEN", "whatever")).toBe("EMAIL_TAKEN")
    expect(errorCode(null, "New problem")).toBeUndefined()
  })
})
