"use client"

import { useState } from "react"
import { ChevronDownIcon } from "lucide-react"
import {
  ModelSelector,
  ModelSelectorContent,
  ModelSelectorTrigger
} from "@/components/ai-elements/model-selector"
import { ModelList } from "@/components/models/model-list"
import { ModelMark } from "@/components/models/model-mark"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import { EFFORTS, type Effort } from "@/libs/ai/efforts"
import type { ModelInfo } from "@/libs/ai/models"

interface ModelPickerProps {
  models: ModelInfo[]
  failedProviders: string[]
  model: ModelInfo
  onChange: (modelId: string) => void
}

/** Botón del modelo elegido; abre el buscador agrupado por servicio. */
export function ModelPicker({
  models,
  failedProviders,
  model,
  onChange
}: ModelPickerProps) {
  const [open, setOpen] = useState(false)

  function pick(modelId: string) {
    onChange(modelId)
    setOpen(false)
  }

  return (
    <ModelSelector
      open={open}
      onOpenChange={setOpen}
    >
      <ModelSelectorTrigger
        aria-label={`Modelo: ${model.name}. Cambiar modelo`}
        className="flex h-8 min-w-0 items-center gap-2 rounded-lg pr-2 pl-1.5 text-sm font-semibold transition-colors hover:bg-muted aria-expanded:bg-muted"
      >
        <ModelMark
          modelId={model.id}
          provider={model.provider}
        />
        <span className="max-w-28 truncate sm:max-w-48">{model.name}</span>
        <ChevronDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
      </ModelSelectorTrigger>

      <ModelSelectorContent
        title="Elegir modelo"
        className="rounded-2xl! shadow-lg sm:max-w-md"
      >
        <ModelList
          models={models}
          failedProviders={failedProviders}
          isSelected={(id) => id === model.id}
          onSelect={pick}
        />
      </ModelSelectorContent>
    </ModelSelector>
  )
}

/** Esfuerzo de razonamiento. Solo en modelos que lo permiten. */
export function EffortPicker({
  effort,
  onChange
}: {
  effort: Effort
  onChange: (effort: Effort) => void
}) {
  const current = EFFORTS.find((item) => item.value === effort) ?? EFFORTS[1]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Esfuerzo de razonamiento: ${current.label}`}
        className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground"
      >
        <EffortMeter level={EFFORTS.indexOf(current) + 1} />
        <span className="hidden sm:inline">{current.label}</span>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        side="top"
        align="start"
        sideOffset={8}
        className="w-56 rounded-xl p-1"
      >
        <DropdownMenuLabel>Esfuerzo de razonamiento</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={effort}
          onValueChange={(value) => onChange(value as Effort)}
        >
          {EFFORTS.map((item, index) => (
            <DropdownMenuRadioItem
              key={item.value}
              value={item.value}
              className="gap-3 rounded-lg py-2"
            >
              <EffortMeter level={index + 1} />
              <span className="flex flex-col">
                <span className="font-medium">{item.label}</span>
                <span className="text-xs text-muted-foreground">
                  {item.hint}
                </span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function EffortMeter({ level }: { level: number }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 14 14"
      className="size-3.5 shrink-0"
    >
      {[0, 1, 2].map((bar) => (
        <rect
          key={bar}
          x={1 + bar * 4.5}
          y={9 - bar * 3.5}
          width="3"
          height={4 + bar * 3.5}
          rx="1"
          fill="currentColor"
          opacity={bar < level ? 1 : 0.25}
        />
      ))}
    </svg>
  )
}
