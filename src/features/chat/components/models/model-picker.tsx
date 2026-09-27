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
import { EFFORTS, type Effort } from "@/libs/ai/efforts"
import type { ModelInfo } from "@/libs/ai/models"
import type { ModelChoice } from "../../types"

/**
 * Botón del modelo elegido; abre el buscador agrupado por servicio. Si el
 * modelo razona, arriba se elige cuánto (y el botón lo muestra con barras).
 */
export function ModelPicker({ choice }: { choice: ModelChoice }) {
  const { models, failedProviders, model, effort, onEffortChange } = choice
  const [open, setOpen] = useState(false)

  function pick(modelId: string) {
    choice.onModelChange(modelId)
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
        {model.reasoning && (
          <span className="text-muted-foreground">
            <EffortMeter level={effortLevel(effort)} />
          </span>
        )}
        <ChevronDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
      </ModelSelectorTrigger>

      <ModelSelectorContent
        title="Elegir modelo"
        className="rounded-2xl! shadow-lg sm:max-w-md"
      >
        {model.reasoning && (
          <EffortChoice
            model={model}
            effort={effort}
            onChange={onEffortChange}
          />
        )}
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

/**
 * Cuánto razona el modelo elegido: Bajo, Medio o Alto, con la pista del
 * elegido debajo. Solo aparece en modelos que lo permiten.
 */
function EffortChoice({
  model,
  effort,
  onChange
}: {
  model: ModelInfo
  effort: Effort
  onChange: (effort: Effort) => void
}) {
  const current = EFFORTS.find((item) => item.value === effort) ?? EFFORTS[1]

  return (
    <div className="flex flex-col gap-2 bg-sidebar px-4 py-3">
      {/* A la derecha queda espacio para la X de cerrar el cuadro. */}
      <div className="flex items-center justify-between gap-3 pr-8">
        <p className="min-w-0 truncate text-xs font-medium text-muted-foreground">
          Razonamiento de {model.name}
        </p>
        <div
          role="radiogroup"
          aria-label="Esfuerzo de razonamiento"
          className="flex shrink-0 rounded-lg bg-background p-0.5"
        >
          {EFFORTS.map((item, index) => (
            <button
              key={item.value}
              type="button"
              role="radio"
              aria-checked={item.value === current.value}
              onClick={() => onChange(item.value)}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                item.value === current.value
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <EffortMeter level={index + 1} />
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{current.hint}</p>
    </div>
  )
}

function effortLevel(effort: Effort): number {
  return EFFORTS.findIndex((item) => item.value === effort) + 1 || 2
}
