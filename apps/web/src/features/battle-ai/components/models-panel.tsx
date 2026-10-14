"use client"

import { useState } from "react"
import { ChevronRightIcon, PlusIcon, XIcon } from "lucide-react"
import {
  ModelSelector,
  ModelSelectorContent,
  ModelSelectorTrigger
} from "@/components/ai-elements/model-selector"
import { ModelList } from "@/components/models/model-list"
import { ModelMark } from "@/components/models/model-mark"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger
} from "@/components/ui/collapsible"
import { SITE } from "@/config/site"
import { type ModelInfo, findModel } from "@/libs/ai/models"
import { DEFAULT_INSTRUCTIONS } from "../libs/instructions"

interface ModelsPanelProps {
  models: ModelInfo[]
  failedProviders: string[]
  selected: string[]
  onToggleModel: (modelId: string) => void
  instructions: string
  onInstructionsChange: (value: string) => void
  busy: boolean
}

/** Quién pelea: los modelos elegidos, el buscador y las instrucciones. */
export function ModelsPanel({
  models,
  failedProviders,
  selected,
  onToggleModel,
  instructions,
  onInstructionsChange,
  busy
}: ModelsPanelProps) {
  return (
    <section
      aria-labelledby="battle-models"
      className="flex flex-col gap-4 rounded-2xl bg-background p-4"
    >
      <header>
        <div className="flex items-baseline justify-between gap-3">
          <h2
            id="battle-models"
            className="text-sm font-semibold"
          >
            Modelos
          </h2>
          <p className="text-xs text-muted-foreground tabular-nums">
            <span className="font-semibold text-foreground">
              {selected.length}
            </span>
            /{SITE.limits.battle.maxModels} elegidos
          </p>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Elige dos o más para compararlos.
        </p>
      </header>

      <div className="flex flex-wrap gap-1.5">
        <ModelChips
          models={models}
          selected={selected}
          onRemove={onToggleModel}
          disabled={busy}
        />
        <AddModelsButton
          models={models}
          failedProviders={failedProviders}
          selected={selected}
          onToggle={onToggleModel}
          disabled={busy || selected.length >= SITE.limits.battle.maxModels}
        />
      </div>

      <AdvancedInstructions
        value={instructions}
        onChange={onInstructionsChange}
        disabled={busy}
      />
    </section>
  )
}

interface ModelChipsProps {
  models: ModelInfo[]
  selected: string[]
  onRemove: (modelId: string) => void
  disabled: boolean
}

/** Los modelos elegidos, cada uno con su botón para quitarlo. */
function ModelChips({ models, selected, onRemove, disabled }: ModelChipsProps) {
  return (
    <ul
      aria-label="Modelos de la batalla"
      className="contents"
    >
      {selected.map((id) => {
        const model = findModel(models, id)
        return (
          <li
            key={id}
            className="flex h-9 items-center gap-2 rounded-xl bg-sidebar pr-1 pl-2 text-sm font-medium"
          >
            <ModelMark
              modelId={model.id}
              provider={model.provider}
            />
            <span className="max-w-36 truncate">{model.name}</span>
            <button
              type="button"
              onClick={() => onRemove(id)}
              disabled={disabled}
              aria-label={`Quitar ${model.name}`}
              className="grid size-7 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
            >
              <XIcon className="size-3.5" />
            </button>
          </li>
        )
      })}
    </ul>
  )
}

interface AddModelsButtonProps {
  models: ModelInfo[]
  failedProviders: string[]
  selected: string[]
  onToggle: (modelId: string) => void
  disabled: boolean
}

/** "Añadir modelo": abre el buscador; cada modelo se marca o desmarca. */
function AddModelsButton({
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

/** El prompt de competencia, plegado: se edita y se restablece. */
function AdvancedInstructions({
  value,
  onChange,
  disabled
}: {
  value: string
  onChange: (value: string) => void
  disabled: boolean
}) {
  const edited = value !== DEFAULT_INSTRUCTIONS

  return (
    <Collapsible className="group">
      <CollapsibleTrigger className="flex w-full items-center gap-1.5 rounded-lg py-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
        <ChevronRightIcon className="size-4 transition-transform group-data-[state=open]:rotate-90" />
        Instrucciones avanzadas
        {edited && (
          <span className="ml-auto text-xs text-foreground">Editadas</span>
        )}
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-2 pt-2">
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          maxLength={SITE.limits.battle.instructionsMaxLength}
          rows={6}
          aria-label="Instrucciones avanzadas"
          className="w-full resize-y rounded-xl bg-sidebar p-3 text-sm leading-relaxed outline-none placeholder:text-muted-foreground focus:bg-muted disabled:opacity-60"
        />
        <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <p>Con Página web se suman las reglas del documento HTML.</p>
          {edited && (
            <button
              type="button"
              onClick={() => onChange(DEFAULT_INSTRUCTIONS)}
              disabled={disabled}
              className="shrink-0 font-medium text-foreground underline underline-offset-4 disabled:opacity-60"
            >
              Restablecer
            </button>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}
