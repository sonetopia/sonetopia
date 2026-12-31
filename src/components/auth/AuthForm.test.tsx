import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { AuthForm, type AuthMode } from "@/components/auth/AuthForm"

vi.mock("@/api/auth", () => ({
  forgotPassword: vi.fn(),
  getSeats: () => Promise.resolve({ users: 102, max: 200, free: 98, waiting: 0 }),
}))
vi.mock("@/components/auth/GoogleSignInButton", () => ({ GoogleSignInButton: () => null }))
vi.mock("@/lib/auth", () => ({ useAuth: () => ({}) }))

afterEach(cleanup)

// Google and GitHub also create an account from the sign-in form
it.each<AuthMode>(["sign-in", "sign-up"])("shows the seats in the %s form", async (mode) => {
  render(<AuthForm mode={mode} onModeChange={() => {}} />)
  expect(await screen.findByText("102 of 200 seats taken")).toBeTruthy()
})
