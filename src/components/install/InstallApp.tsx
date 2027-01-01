import { Download } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  installGuideFor,
  requestInstall,
  setInstallHelpOpen,
  useInstall,
  type InstallGuide,
} from "@/lib/install"
import { t, useLang, type Message } from "@/lib/i18n"

const GUIDES: Record<InstallGuide, { title: Message; steps: Message[]; note?: Message }> = {
  ios: {
    title: "Add to Home Screen",
    steps: [
      "Tap the Share button (the square with an arrow pointing up). In Safari it is in the toolbar, sometimes behind the ••• button.",
      "Scroll down and tap “Add to Home Screen”.",
      "Tap “Add”. Sonetopia now opens from your Home Screen like any other app.",
    ],
    note: "No such option? You may be inside another app's browser (Instagram, WhatsApp and the like). Open this page in Safari first.",
  },
  android: {
    title: "Install Sonetopia",
    steps: [
      "Open your browser's menu (usually ⋮ or ☰).",
      "Tap “Install app” or “Add to Home screen”.",
      "Confirm. Sonetopia now opens from your Home screen like any other app.",
    ],
    note: "Already installed? Look for Sonetopia in your app list. Inside another app's browser, open this page in Chrome first.",
  },
  "mac-safari": {
    title: "Add to Dock",
    steps: ["In the Safari menu bar, choose File.", "Click “Add to Dock”, then “Add”."],
  },
  desktop: {
    title: "Install Sonetopia",
    steps: [
      "Look for the install icon at the right end of the address bar.",
      "Or open the browser menu and choose “Install Sonetopia”.",
    ],
    note: "Already installed? Open it from your apps instead.",
  },
}

/**
 * A labelled button that says what it does. By default a pill, whose round ends sit well beside
 * the avatar in the app; `shape="default"` is a plain button, for beside other plain buttons.
 */
export function InstallButton({ shape = "pill" }: { shape?: "pill" | "default" }) {
  useLang()
  const { available } = useInstall()
  if (!available) return null
  return (
    <Button
      variant="secondary"
      size={shape === "pill" ? "sm" : "default"}
      // as tall as the 32px avatar next to it
      className={shape === "pill" ? "h-8! rounded-full px-3.5" : undefined}
      onClick={() => void requestInstall()}
    >
      <Download />
      {/* the header of the public pages has no room for the words on a phone */}
      <span className={shape === "default" ? "max-sm:sr-only" : undefined}>{t("Install app")}</span>
    </Button>
  )
}

/** Mounted once at the app root, so it survives whatever opened it closing. */
export function InstallHelpDialog() {
  useLang()
  const { helpOpen } = useInstall()
  const guide = GUIDES[installGuideFor(navigator.userAgent, navigator.maxTouchPoints) ?? "desktop"]

  return (
    <Dialog open={helpOpen} onOpenChange={setInstallHelpOpen}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t(guide.title)}</DialogTitle>
          <DialogDescription>{t("It takes a few seconds and needs no app store.")}</DialogDescription>
        </DialogHeader>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          {guide.steps.map((step) => (
            <li key={step}>{t(step)}</li>
          ))}
        </ol>
        {guide.note ? <p className="text-xs text-muted-foreground">{t(guide.note)}</p> : null}
      </DialogContent>
    </Dialog>
  )
}
