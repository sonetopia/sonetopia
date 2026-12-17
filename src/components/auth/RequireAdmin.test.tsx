import { cleanup, render, screen } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { RequireAdmin } from "@/components/auth/RequireAdmin"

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
