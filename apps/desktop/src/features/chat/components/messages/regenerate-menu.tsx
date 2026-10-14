"use client"

import { useState } from "react"
import { RotateCcwIcon, ShuffleIcon } from "lucide-react"
import {
  ModelSelector,
  ModelSelectorContent
} from "@/components/ai-elements/model-selector"
import { ModelList } from "@/components/models/model-list"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import type { ModelInfo } from "@/libs/ai/models"

/**
 * El botón de regenerar: con el mismo modelo o con otro (el elegido en el
 * cuadro de texto no cambia).
 */
export function RegenerateMenu({
  models,
  current,
  onRegenerate
}: {
  models: ModelInfo[]
  /** El modelo que escribió esta respuesta. */
  current: ModelInfo
  onRegenerate: (model?: ModelInfo) => void
}) {
  const [picking, setPicking] = useState(false)

  function pick(modelId: string) {
    setPicking(false)
    onRegenerate(models.find((item) => item.id === modelId))
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Regenerar"
          title="Regenerar"
          className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground"
        >
          <RotateCcwIcon className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="w-56 rounded-xl p-1"
        >
          <DropdownMenuItem onSelect={() => onRegenerate()}>
            <RotateCcwIcon />
            <span className="min-w-0 flex-1 truncate">
              Otra vez con {current.name}
            </span>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setPicking(true)}>
            <ShuffleIcon />
            Con otro modelo…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ModelSelector
        open={picking}
        onOpenChange={setPicking}
      >
        <ModelSelectorContent
          title="Regenerar con otro modelo"
          className="rounded-2xl! shadow-lg sm:max-w-md"
        >
          <ModelList
            models={models}
            failedProviders={[]}
            isSelected={(id) => id === current.id}
            onSelect={pick}
          />
        </ModelSelectorContent>
      </ModelSelector>
    </>
  )
}
