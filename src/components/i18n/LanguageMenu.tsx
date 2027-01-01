import { Languages } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { LANGUAGES, setLang, t, useLang, type Lang } from "@/lib/i18n"

function LanguageOptions() {
  const lang = useLang()
  return (
    <DropdownMenuRadioGroup value={lang} onValueChange={(value) => setLang(value as Lang)}>
      {LANGUAGES.map((item) => (
        <DropdownMenuRadioItem key={item.value} value={item.value} lang={item.value} closeOnClick>
          {item.label}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  )
}

/** "Language" inside another menu. */
export function LanguageSubmenu() {
  useLang()
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <Languages />
        {t("Language")}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-44">
        <LanguageOptions />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}

/** The same choice as a button of its own, for pages without the account menu. */
export function LanguageButton() {
  useLang()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon-lg" aria-label={t("Language")} />}
      >
        <Languages />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <LanguageOptions />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
