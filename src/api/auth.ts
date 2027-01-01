import { requestRoot } from "@/api/client"
import type { AuthUser } from "@/lib/session"
import type { StorageUsage } from "@/lib/storage"
import { t } from "@/lib/i18n"

export type UserResponse = AuthUser

export type AuthResponse = {
  token: string
  tokenType: string
  expiresIn: number
  refreshTokenExpiresIn?: number
  user: UserResponse
}

export type LoginInput = {
  username: string
  password: string
}

export type RegisterInput = {
  name: string
  username: string
  email: string
  password: string
}

export type UpdateUserInput = {
  name: string
  username: string
  password?: string
  currentPassword?: string
}

export type ResendVerificationInput = {
  email: string
}

export type GoogleLoginInput = {
  idToken: string
}

export type GithubLoginInput = {
  code: string
}

export type Seats = {
  /** Verified users. */
  users: number
  /** Null without a limit, like `free`. */
  max: number | null
  free: number | null
  waiting: number
}

export async function getSeats() {
  const seats = await requestRoot<Seats>("/auth/seats", undefined, { authenticated: false })
  if (!seats) throw new Error(t("Could not read the number of seats"))
  return seats
}

export async function login(input: LoginInput) {
  const auth = await requestRoot<AuthResponse>(
    "/auth/login",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
    { authenticated: false, credentials: "include" }
  )
  if (!auth) throw new Error(t("Login failed"))
  return auth
}

export async function register(input: RegisterInput) {
  const auth = await requestRoot<AuthResponse>(
    "/auth/register",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
    { authenticated: false, credentials: "include" }
  )
  if (!auth) throw new Error(t("Registration failed"))
  return auth
}

export async function loginWithGoogle(input: GoogleLoginInput) {
  const auth = await requestRoot<AuthResponse>(
    "/auth/google",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
    { authenticated: false, credentials: "include" }
  )
  if (!auth) throw new Error(t("Google sign-in failed"))
  return auth
}

export async function loginWithGithub(input: GithubLoginInput) {
  const auth = await requestRoot<AuthResponse>(
    "/auth/github",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
    { authenticated: false, credentials: "include" }
  )
  if (!auth) throw new Error(t("GitHub sign-in failed"))
  return auth
}

export async function verifyEmail(token: string) {
  const message = await requestRoot<string>(
    `/auth/verify-email?token=${encodeURIComponent(token)}`,
    undefined,
    { authenticated: false }
  )
  if (!message) throw new Error(t("Email verification failed"))
  return message
}

export async function resendVerification(input: ResendVerificationInput) {
  const message = await requestRoot<string>(
    "/auth/resend-verification",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
    { authenticated: false }
  )
  if (!message) throw new Error(t("Could not resend the verification email"))
  return message
}

export async function forgotPassword(email: string) {
  const message = await requestRoot<string>(
    "/auth/forgot-password",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    },
    { authenticated: false }
  )
  if (!message) throw new Error(t("Could not send the reset email"))
  return message
}

export async function resetPassword(token: string, password: string) {
  const message = await requestRoot<string>(
    "/auth/reset-password",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    },
    { authenticated: false }
  )
  if (!message) throw new Error(t("Could not reset the password"))
  return message
}

export async function getCurrentUser(options?: { notifyUnauthorized?: boolean }) {
  const user = await requestRoot<UserResponse>("/me", undefined, options)
  if (!user) throw new Error(t("Could not load your account"))
  return user
}

export async function getStorageUsage(options?: { notifyUnauthorized?: boolean }) {
  const usage = await requestRoot<StorageUsage>("/me/storage", undefined, options)
  if (!usage) throw new Error(t("Could not load storage usage"))
  return usage
}

export async function updateCurrentUser(input: UpdateUserInput) {
  const user = await requestRoot<UserResponse>("/me", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  })
  if (!user) throw new Error(t("Could not update your account"))
  return user
}

export async function deleteCurrentUser() {
  await requestRoot<unknown>("/me", { method: "DELETE" })
}

export async function logout() {
  await requestRoot<unknown>(
    "/auth/logout",
    { method: "POST" },
    { authenticated: false, notifyUnauthorized: false, credentials: "include" }
  )
}
