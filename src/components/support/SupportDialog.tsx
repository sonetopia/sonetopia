import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { ExternalLink, Heart } from "lucide-react"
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
  type SupportReason,
} from "@/lib/support"

type SupportValue = { openSupport: (reason?: SupportReason) => void }

const SupportContext = createContext<SupportValue | null>(null)

export function SupportDialogProvider({ children }: { children: ReactNode }) {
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
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <span className="mb-1 grid size-10 place-items-center rounded-full bg-primary/10 text-primary">
              <Heart className="size-5" />
            </span>
            <DialogTitle>{copy.title}</DialogTitle>
            <DialogDescription className="sr-only">Ways to support Sonetopia</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
            {copy.body.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
          <ul className="flex flex-col gap-2">
            {SUPPORT_LINKS.map((link) => (
              <li key={link.id}>
                <Button
                  variant="outline"
                  className="h-auto w-full justify-between px-3 py-2.5"
                  render={<a href={link.url} target="_blank" rel="noopener noreferrer" />}
                >
                  <span className="flex flex-col items-start text-left">
                    <span className="font-medium">{link.label}</span>
                    <span className="text-xs font-normal text-muted-foreground">{link.hint}</span>
                  </span>
                  <ExternalLink />
                </Button>
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setReason(null)}>
              Maybe later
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
