import { describe, expect, it } from "vitest"
import { withLibraryTail } from "@/lib/playback"

const t = (id: string) => ({ id })

describe("withLibraryTail", () => {
  it("keeps the picked order and appends the rest of the library", () => {
    const library = [t("a"), t("b"), t("c"), t("d")]
    expect(withLibraryTail([t("c"), t("a")], library).map((x) => x.id)).toEqual([
      "c",
      "a",
      "b",
      "d",
    ])
  })

  it("does not duplicate when everything was picked", () => {
    const library = [t("a"), t("b")]
    expect(withLibraryTail(library, library).map((x) => x.id)).toEqual(["a", "b"])
  })

  it("handles an empty library", () => {
    expect(withLibraryTail([t("a")], []).map((x) => x.id)).toEqual(["a"])
  })
})
