import { SlidersVertical } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SidebarMenuButton } from "@/components/ui/sidebar"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { usePlayer } from "@/components/player/PlayerProvider"
import {
  bandLabel,
  EQ_BANDS,
  EQ_LIMIT_DB,
  EQ_PRESETS,
  equalizerSupported,
  presetOf,
} from "@/lib/equalizer"
import { t, useLang } from "@/lib/i18n"
import { installGuideFor } from "@/lib/install"

const signed = (gain: number) => `${gain > 0 ? "+" : gain < 0 ? "−" : ""}${Math.abs(gain)} dB`

/** Sidebar entry; highlighted while the equalizer is on. */
export function EqualizerMenu({ onOpen }: { onOpen: () => void }) {
  useLang()
  const { equalizer } = usePlayer()

  return (
    <SidebarMenuButton tooltip={t("Equalizer")} isActive={equalizer.enabled} onClick={onOpen}>
      <SlidersVertical />
      <span>{t("Equalizer")}</span>
      <Badge variant="secondary" className="ml-auto group-data-[collapsible=icon]:hidden">
        {t("Beta")}
      </Badge>
    </SidebarMenuButton>
  )
}

/** Belongs outside the sidebar: on a phone that closes, with everything in it, when this opens. */
export function EqualizerDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  useLang()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {t("Equalizer")}
            <Badge variant="secondary">{t("Beta")}</Badge>
          </DialogTitle>
          <DialogDescription>
            {t("Shape the sound while you listen. Downloads and exported videos stay as they are.")}
          </DialogDescription>
        </DialogHeader>
        <EqualizerControls />
      </DialogContent>
    </Dialog>
  )
}

function EqualizerControls() {
  useLang()
  const { equalizer, setEqualizer } = usePlayer()
  const { enabled, gains } = equalizer
  const supported = equalizerSupported()
  const preset = presetOf(gains)
  const presets = [
    ...EQ_PRESETS.map((item) => ({ value: item.id, label: t(item.label) })),
    // only listed while it describes the sliders; it cannot be picked
    ...(preset === "custom" ? [{ value: "custom", label: t("Custom") }] : []),
  ]

  if (!supported) {
    return <p className="text-sm text-muted-foreground">{t("This browser does not support the equalizer.")}</p>
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="equalizer-enabled">{t("Turn the equalizer on")}</Label>
        <Switch
          id="equalizer-enabled"
          checked={enabled}
          onCheckedChange={(checked) => setEqualizer({ enabled: checked })}
        />
      </div>

      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">{t("Preset")}</span>
        <Select
          items={presets}
          value={preset}
          disabled={!enabled}
          onValueChange={(value) => {
            const next = EQ_PRESETS.find((item) => item.id === value)
            if (next) setEqualizer({ gains: next.gains })
          }}
        >
          <SelectTrigger size="sm" aria-label={t("Preset")} className="min-w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {presets.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-[auto_repeat(5,minmax(0,1fr))] gap-x-1 text-center text-xs tabular-nums">
        {/* the scale beside the sliders, level with their ends and middle */}
        <div aria-hidden className="flex h-44 flex-col justify-between self-center text-right text-muted-foreground">
          <span>+{EQ_LIMIT_DB}</span>
          <span>0</span>
          <span>−{EQ_LIMIT_DB}</span>
        </div>
        {EQ_BANDS.map((hz, index) => (
          <div key={hz} className="flex flex-col items-center gap-2">
            <span>{signed(gains[index])}</span>
            <div className="h-44">
              <Slider
                orientation="vertical"
                aria-label={t("{band} level", { band: bandLabel(hz) })}
                min={-EQ_LIMIT_DB}
                max={EQ_LIMIT_DB}
                step={1}
                value={gains[index]}
                disabled={!enabled}
                onValueChange={(value) =>
                  setEqualizer({ gains: gains.map((gain, band) => (band === index ? (value as number) : gain)) })
                }
              />
            </div>
            <span className="text-muted-foreground">{bandLabel(hz)}</span>
          </div>
        ))}
      </div>

      {installGuideFor(navigator.userAgent, navigator.maxTouchPoints) === "ios" ? (
        <p className="text-xs text-muted-foreground">
          {t("On iPhone, music may stop when the screen locks while the equalizer is on. Turn it off if that happens.")}
        </p>
      ) : null}
    </div>
  )
}
