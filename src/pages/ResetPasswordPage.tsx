import { useState, type FormEvent } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { ArrowRight, CircleAlert, KeyRound, MailCheck } from "lucide-react"
import { resetPassword } from "@/api/auth"
import { useAuthDialog } from "@/components/auth/AuthDialog"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ApiError } from "@/api/client"
import { t, useLang } from "@/lib/i18n"

type ResetState =
  | { status: "form" }
  | { status: "done"; message: string }
  | { status: "failed"; message: string }

export function ResetPasswordPage() {
  useLang()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { openAuth } = useAuthDialog()
  const token = searchParams.get("token")
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [state, setState] = useState<ResetState>(() =>
    token
      ? { status: "form" }
      : { status: "failed", message: t("The reset token is missing from this link.") }
  )

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!token || submitting) return
    if (password !== confirm) {
      setFormError(t("The two passwords do not match."))
      return
    }

    setFormError(null)
    setSubmitting(true)
    try {
      await resetPassword(token, password)
      setState({ status: "done", message: t("Password updated. You can sign in with it now.") })
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : t("Could not reset the password.")
      // A bad link will not get better by retrying; a bad password will.
      if (cause instanceof ApiError && cause.code === "INVALID_RESET_LINK") setState({ status: "failed", message })
      else setFormError(message)
    } finally {
      setSubmitting(false)
    }
  }

  function toSignIn() {
    navigate("/", { replace: true })
    openAuth("sign-in")
  }

  return (
    <div className="mx-auto flex min-h-[calc(100svh-10rem)] w-full max-w-lg items-center px-4 py-12">
      <Card className="w-full">
        <CardHeader>
          <span className="mb-2 grid size-11 place-items-center rounded-full bg-primary/10 text-primary">
            {state.status === "done" ? (
              <MailCheck className="size-5" />
            ) : state.status === "failed" ? (
              <CircleAlert className="size-5 text-destructive" />
            ) : (
              <KeyRound className="size-5" />
            )}
          </span>
          <CardTitle>
            {state.status === "done"
              ? t("Password updated")
              : state.status === "failed"
                ? t("This link does not work")
                : t("Choose a new password")}
          </CardTitle>
          <CardDescription>
            {state.status === "form"
              ? t("Pick something you have not used here before. You will be signed out of your other devices.")
              : state.status === "done"
                ? state.message
                : t("{message} Reset links work once and for one hour, so you may need to ask for a new one.", { message: state.message })}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {state.status === "form" ? (
            <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
              <Field>
                <FieldLabel htmlFor="reset-password">{t("New password")}</FieldLabel>
                <Input
                  id="reset-password"
                  type="password"
                  value={password}
                  autoComplete="new-password"
                  placeholder={t("At least 6 characters")}
                  required
                  minLength={6}
                  maxLength={100}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="reset-confirm">{t("Confirm new password")}</FieldLabel>
                <Input
                  id="reset-confirm"
                  type="password"
                  value={confirm}
                  autoComplete="new-password"
                  placeholder={t("Repeat your password")}
                  required
                  minLength={6}
                  maxLength={100}
                  onChange={(event) => setConfirm(event.target.value)}
                />
              </Field>
              {formError ? (
                <p role="alert" className="text-xs text-destructive">
                  {formError}
                </p>
              ) : null}
              <Button type="submit" disabled={submitting}>
                {submitting ? t("Saving...") : t("Save new password")}
              </Button>
            </form>
          ) : (
            <Button className="w-full" onClick={toSignIn}>
              {state.status === "done" ? t("Continue to sign in") : t("Back to sign in")}
              <ArrowRight />
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
