import type { SceneId } from "@/lib/fusion/film"
import { buildCalendar } from "@/lib/fusion/scenes/calendar"
import { buildEditor } from "@/lib/fusion/scenes/editor"
import { buildExcel } from "@/lib/fusion/scenes/excel"
import { buildGoogle } from "@/lib/fusion/scenes/google"
import { buildLockscreen } from "@/lib/fusion/scenes/lockscreen"
import { buildMaps } from "@/lib/fusion/scenes/maps"
import { buildNewspaper } from "@/lib/fusion/scenes/newspaper"
import { buildNotes } from "@/lib/fusion/scenes/notes"
import type { BuildScene } from "@/lib/fusion/scenes/scene"
import { buildWord } from "@/lib/fusion/scenes/word"

export const SCENES: Record<SceneId, BuildScene> = {
  word: buildWord,
  google: buildGoogle,
  lockscreen: buildLockscreen,
  newspaper: buildNewspaper,
  maps: buildMaps,
  calendar: buildCalendar,
  excel: buildExcel,
  editor: buildEditor,
  notes: buildNotes,
}
