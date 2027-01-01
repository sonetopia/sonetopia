import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { ExternalLink, Heart } from "lucide-react"
import { GithubMark } from "@/components/shared/GithubMark"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  SUPPORT_COPY,
  SUPPORT_EVENT,
  SUPPORT_LINKS,
  SUPPORT_OPEN_SOURCE,
  type SupportReason,
} from "@/lib/support"
import { t, useLang } from "@/lib/i18n"

type SupportValue = { openSupport: (reason?: SupportReason) => void }

const SupportContext = createContext<SupportValue | null>(null)

export function SupportDialogProvider({ children }: { children: ReactNode }) {
  useLang()
  const [reason, setReason] = useState<SupportReason | null>(null)

  const value = useMemo<SupportValue>(() => ({ openSupport: (next = "general") => setReason(next) }), [])

  // API errors about capacity (full server, full storage) arrive as an event.
  useEffect(() => {
    const onSupport = (event: Event) => setReason((event as CustomEvent<SupportReason>).detail)
    window.addEventListener(SUPPORT_EVENT, onSupport)
    return () => window.removeEventListener(SUPPORT_EVENT, onSupport)
  }, [])

  const copy = SUPPORT_COPY[reason ?? "general"]

  return (
    <SupportContext.Provider value={value}>
      {children}
      <Dialog open={reason !== null} onOpenChange={(open) => !open && setReason(null)}>
        <DialogContent className="flex max-h-[85svh] flex-col overflow-hidden sm:max-w-lg">
          <DialogHeader className="shrink-0">
            <span className="mb-1 grid size-10 place-items-center rounded-full bg-primary/10 text-primary">
              <Heart className="size-5" />
            </span>
            <DialogTitle>{t(copy.title)}</DialogTitle>
            <DialogDescription className="sr-only">{t("Ways to support Sonetopia")}</DialogDescription>
          </DialogHeader>
          <div className="scrollbar-none -mx-4 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4">
            <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
              {copy.body.map((paragraph) => (
                <p key={paragraph}>{t(paragraph)}</p>
              ))}
            </div>
            <ul className="flex flex-col gap-2 mb-1">
              {SUPPORT_LINKS.map((link) => (
                <li key={link.id}>
                  <Button
                    variant="outline"
                    className="h-auto w-full justify-between px-3 py-2.5"
                    render={<a href={link.url} target="_blank" rel="noopener noreferrer" />}
                  >
                    <span className="flex flex-col items-start text-left">
                      <span className="font-medium">{link.label}</span>
                      <span className="text-xs font-normal text-muted-foreground">{t(link.hint)}</span>
                    </span>
                    <ExternalLink />
                  </Button>
                </li>
              ))}
            </ul>
            <div className="space-y-3 border-t pt-3">
              <p className="text-sm leading-relaxed text-muted-foreground">{t(SUPPORT_OPEN_SOURCE.text)}</p>
              <Button
                variant="outline"
                className="h-auto w-full justify-between px-3 py-2.5"
                render={<a href={SUPPORT_OPEN_SOURCE.url} target="_blank" rel="noopener noreferrer" />}
              >
                <span className="flex items-center gap-3 text-left">
                  <GithubMark className="size-5 shrink-0" />
                  <span className="flex flex-col items-start">
                    <span className="font-medium">{t(SUPPORT_OPEN_SOURCE.label)}</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      {t(SUPPORT_OPEN_SOURCE.hint)}
                    </span>
                  </span>
                </span>
                <ExternalLink />
              </Button>
            </div>
          </div>
          <DialogFooter className="shrink-0">
            <Button onClick={() => setReason(null)}>
              {t("Maybe later")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SupportContext.Provider>
  )
}

export function useSupport() {
  const value = useContext(SupportContext)
  if (!value) throw new Error("useSupport must be used within SupportDialogProvider")
  return value
}
