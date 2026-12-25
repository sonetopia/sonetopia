import { cleanup, render, screen } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { RequireAdmin, RequireVideoExport } from "@/components/auth/RequireAdmin"

const auth = vi.hoisted(() => ({ value: {} as { user?: { isAdmin?: boolean | null }; loading: boolean } }))
vi.mock("@/lib/auth", () => ({ useAuth: () => auth.value }))

function renderAt() {
  render(
    <MemoryRouter initialEntries={["/promo-studio"]}>
      <Routes>
        <Route path="/" element={<p>home</p>} />
        <Route
          path="/promo-studio"
          element={
            <RequireAdmin>
              <p>studio</p>
            </RequireAdmin>
          }
        />
      </Routes>
    </MemoryRouter>
  )
}

describe("RequireAdmin", () => {
  afterEach(cleanup)

  beforeEach(() => {
    auth.value = { loading: false }
  })

  it("lets administrators in", () => {
    auth.value = { loading: false, user: { isAdmin: true } }
    renderAt()
    expect(screen.getByText("studio")).toBeTruthy()
  })

  it.each([
    ["a guest", undefined],
    ["a listener", { isAdmin: false }],
    ["a user with no role flag", { isAdmin: null }],
  ])("sends %s home", (_label, user) => {
    auth.value = { loading: false, user }
    renderAt()
    expect(screen.getByText("home")).toBeTruthy()
    expect(screen.queryByText("studio")).toBeNull()
  })

  it("waits for the session to load instead of bouncing an admin", () => {
    auth.value = { loading: true }
    renderAt()
    expect(screen.queryByText("home")).toBeNull()
    expect(screen.queryByText("studio")).toBeNull()
  })
})

describe("RequireVideoExport", () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllEnvs()
  })

  function renderExports() {
    render(
      <MemoryRouter initialEntries={["/exports"]}>
        <Routes>
          <Route path="/" element={<p>home</p>} />
          <Route
            path="/exports"
            element={
              <RequireVideoExport>
                <p>exports</p>
              </RequireVideoExport>
            }
          />
        </Routes>
      </MemoryRouter>
    )
  }

  it.each([
    ["an administrator", "admin", true, "exports"],
    ["a listener", "admin", false, "home"],
    ["a listener, once it is for everyone", "everyone", false, "exports"],
  ])("shows %s the right page", (_label, setting, isAdmin, page) => {
    vi.stubEnv("VITE_VIDEO_EXPORT", setting)
    auth.value = { loading: false, user: { isAdmin } }
    renderExports()
    expect(screen.getByText(page)).toBeTruthy()
  })
})
