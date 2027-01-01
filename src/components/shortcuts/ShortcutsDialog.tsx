import { createContext, useContext, useMemo, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { SHORTCUTS, SHORTCUT_GROUPS, keyLabel } from "@/lib/shortcuts"
import { t, useLang } from "@/lib/i18n"

type ShortcutsValue = {
  open: boolean
  openShortcuts: () => void
  toggleShortcuts: () => void
}

const ShortcutsContext = createContext<ShortcutsValue | null>(null)

export function useShortcutsDialog() {
  const value = useContext(ShortcutsContext)
  if (!value) throw new Error("useShortcutsDialog must be used inside ShortcutsDialogProvider")
  return value
}

export function ShortcutsDialogProvider({ children }: { children: ReactNode }) {
  useLang()
  const [open, setOpen] = useState(false)
  const value = useMemo<ShortcutsValue>(
    () => ({
      open,
      openShortcuts: () => setOpen(true),
      toggleShortcuts: () => setOpen((previous) => !previous),
    }),
    [open]
  )

  return (
    <ShortcutsContext.Provider value={value}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[85svh] flex-col overflow-hidden sm:max-w-md">
          <DialogHeader className="shrink-0">
            <DialogTitle>{t("Keyboard shortcuts")}</DialogTitle>
            <DialogDescription>{t("They work anywhere, except while typing or with a dialog open.")}</DialogDescription>
          </DialogHeader>
          <div className="scrollbar-none -mx-4 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4">
            {SHORTCUT_GROUPS.map((group) => (
              <section key={group} aria-labelledby={`shortcuts-${group}`} className="flex flex-col gap-1.5">
                <h3 id={`shortcuts-${group}`} className="text-xs font-medium text-muted-foreground">
                  {t(group)}
                </h3>
                <ul className="flex flex-col gap-1.5">
                  {SHORTCUTS.filter((item) => item.group === group).map((item) => (
                    <li key={item.label} className="flex items-center justify-between gap-3 text-sm">
                      <span>{t(item.label)}</span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {item.keys.map((chord, index) => (
                          <span key={chord.join("+")} className="flex items-center gap-1.5">
                            {index > 0 ? (
                              <span aria-hidden="true" className="text-xs text-muted-foreground">
                                /
                              </span>
                            ) : null}
                            <span className="flex items-center gap-0.5">
                              {chord.map((key) => (
                                <kbd
                                  key={key}
                                  className="min-w-6 rounded border bg-muted px-1.5 py-0.5 text-center font-mono text-xs"
                                >
                                  {keyLabel(key)}
                                </kbd>
                              ))}
                            </span>
                          </span>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <DialogFooter className="shrink-0">
            <DialogClose render={<Button />}>{t("Close")}</DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ShortcutsContext.Provider>
  )
}
