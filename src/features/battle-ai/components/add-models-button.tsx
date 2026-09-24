"use client"

import { useState } from "react"
import { PlusIcon } from "lucide-react"
import {
  ModelSelector,
  ModelSelectorContent,
  ModelSelectorTrigger
} from "@/components/ai-elements/model-selector"
import { ModelList } from "@/components/models/model-list"
import { type ModelInfo } from "@/libs/ai/models"

interface AddModelsButtonProps {
  models: ModelInfo[]
  failedProviders: string[]
  selected: string[]
  onToggle: (modelId: string) => void
  disabled: boolean
}

/** "Añadir modelo": abre el buscador; cada modelo se marca o desmarca. */
export function AddModelsButton({
  models,
  failedProviders,
  selected,
  onToggle,
  disabled
}: AddModelsButtonProps) {
  const [open, setOpen] = useState(false)

  return (
    <ModelSelector
      open={open}
      onOpenChange={setOpen}
    >
      <ModelSelectorTrigger
        disabled={disabled}
        className="flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar hover:text-foreground disabled:opacity-40 aria-expanded:bg-sidebar"
      >
        <PlusIcon className="size-4" />
        Añadir modelo
      </ModelSelectorTrigger>
      <ModelSelectorContent
        title="Modelos de la batalla"
        className="rounded-2xl! shadow-lg sm:max-w-md"
      >
        <ModelList
          models={models}
          failedProviders={failedProviders}
          isSelected={(id) => selected.includes(id)}
          onSelect={onToggle}
        />
      </ModelSelectorContent>
    </ModelSelector>
  )
}
