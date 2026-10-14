"use client"

import { useEffect, useState } from "react"
import { AppWindowIcon, PictureInPicture2Icon } from "lucide-react"
import { ShortcutKeys } from "@/components/shortcut-keys"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@/components/ui/tooltip"
import { useShortcut } from "@/hooks/use-shortcut"
import { SHORTCUTS } from "@/libs/shortcuts"
import { getDesktop } from "../libs/desktop"

/**
 * El botón del modo compacto, en la barra de título junto a los botones de la
 * ventana. Solo se ve en el escritorio (`desktop:flex`).
 */
export function WindowTools() {
  const [compact, setCompact] = useState(false)

  useEffect(() => getDesktop()?.onCompactChange(setCompact), [])
  useShortcut(SHORTCUTS.compact, () => getDesktop()?.toggleCompact())

  const label = compact ? "Salir del modo compacto" : "Modo compacto"
  const Icon = compact ? AppWindowIcon : PictureInPicture2Icon

  return (
    <div className="window-tools hidden desktop:flex">
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={() => getDesktop()?.toggleCompact()}
            aria-label={label}
            aria-pressed={compact}
            className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
          >
            <Icon className="size-4" />
          </button>
        </TooltipTrigger>
        <TooltipContent
          side="bottom"
          className="flex items-center gap-2"
        >
          {compact ? label : "Modo compacto · siempre encima"}
          <ShortcutKeys shortcut={SHORTCUTS.compact} />
        </TooltipContent>
      </Tooltip>
    </div>
  )
}
