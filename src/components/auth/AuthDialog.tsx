import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { AuthForm, type AuthMode } from "@/components/auth/AuthForm"
import { UNAUTHORIZED_EVENT } from "@/lib/session"
import { SUPPORT_EVENT, type SupportReason } from "@/lib/support"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { t, useLang } from "@/lib/i18n"

type AuthDialogValue = {
  openAuth: (mode?: AuthMode) => void
}

const AuthDialogContext = createContext<AuthDialogValue | null>(null)

export function AuthDialogProvider({ children }: { children: ReactNode }) {
  useLang()
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<AuthMode>("sign-in")
  const [verifying, setVerifying] = useState(false)

  const value = useMemo<AuthDialogValue>(
    () => ({
      openAuth: (nextMode = "sign-in") => {
        setMode(nextMode)
        setVerifying(false)
        setOpen(true)
      },
    }),
    []
  )

  // Any API call that ends in 401 (guest, or a session that could not be refreshed) lands here.
  useEffect(() => {
    const handleUnauthorized = () => {
      setMode("sign-in")
      setVerifying(false)
      setOpen(true)
    }
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized)
  }, [])

  // Being put on the waiting list ends the sign-up: the support dialog takes over.
  useEffect(() => {
    const handleSupport = (event: Event) => {
      if ((event as CustomEvent<SupportReason>).detail === "users") setOpen(false)
    }
    window.addEventListener(SUPPORT_EVENT, handleSupport)
    return () => window.removeEventListener(SUPPORT_EVENT, handleSupport)
  }, [])

  return (
    <AuthDialogContext.Provider value={value}>
      {children}
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen)
          if (!nextOpen) setVerifying(false)
        }}
      >
        <DialogContent
          initialFocus={() => document.getElementById("auth-username")}
          className={
            verifying
              ? undefined
              : mode === "sign-up"
              ? "scrollbar-none max-h-[calc(100svh-2rem)] overflow-y-auto p-0 sm:max-w-4xl"
              : "sm:max-w-md"
          }
        >
          <DialogTitle className="sr-only">
            {mode === "sign-up" ? t("Create your account") : t("Sign in")}
          </DialogTitle>
          <AuthForm
            key={`${mode}-${open}`}
            mode={mode}
            onModeChange={setMode}
            onSuccess={() => setOpen(false)}
            onVerificationChange={setVerifying}
          />
        </DialogContent>
      </Dialog>
    </AuthDialogContext.Provider>
  )
}

export function useAuthDialog() {
  const context = useContext(AuthDialogContext)
  if (!context) throw new Error("useAuthDialog must be used inside AuthDialogProvider")
  return context
}
