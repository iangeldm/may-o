"use client"

import { useState } from "react"
import { ChevronDownIcon } from "lucide-react"
import {
  ModelSelector,
  ModelSelectorContent,
  ModelSelectorEmpty,
  ModelSelectorGroup,
  ModelSelectorInput,
  ModelSelectorItem,
  ModelSelectorList,
  ModelSelectorName,
  ModelSelectorTrigger
} from "@/components/ai-elements/model-selector"
import { BrandLogo } from "@/components/brand-logo"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import { EFFORTS, type Effort, PROVIDERS, findProvider } from "@/features/user"
import { DEFAULT_MODEL, type ModelInfo, formatContext } from "../../libs/models"
import { ModelMark } from "./model-mark"

/** Grupo de un modelo: su servicio (OpenRouter separa gratis y de pago). */
function groupOf(model: ModelInfo): string {
  if (model.source === "openrouter") {
    return model.free ? "OpenRouter · Gratis" : "OpenRouter · De pago"
  }
  return findProvider(model.source)?.name ?? model.source
}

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

  const groups = new Map<string, ModelInfo[]>()
  for (const item of models) {
    if (item.id === DEFAULT_MODEL.id) continue
    const group = groupOf(item)
    groups.set(group, [...(groups.get(group) ?? []), item])
  }
  const hasAuto = models.some((item) => item.id === DEFAULT_MODEL.id)

  const order = [
    "OpenRouter · Gratis",
    "OpenRouter · De pago",
    ...PROVIDERS.map((provider) => provider.name)
  ]
  const sortedGroups = [...groups.entries()].sort(
    ([a], [b]) => order.indexOf(a) - order.indexOf(b)
  )
  const failedNames = failedProviders.map((id) => findProvider(id)?.name ?? id)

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
        <ModelSelectorInput placeholder="Buscar modelo o proveedor…" />
        <ModelSelectorList className="max-h-[min(26rem,60dvh)]">
          <ModelSelectorEmpty>Ningún modelo coincide.</ModelSelectorEmpty>

          {hasAuto && (
            <ModelSelectorGroup heading="Recomendado">
              <ModelItem
                model={DEFAULT_MODEL}
                selected={DEFAULT_MODEL.id === model.id}
                onSelect={pick}
                note="OpenRouter elige uno gratuito"
              />
            </ModelSelectorGroup>
          )}

          {sortedGroups.map(([group, items]) => (
            <ModelSelectorGroup
              key={group}
              heading={
                <span className="flex items-center gap-1.5">
                  <BrandLogo
                    name={group.split(" · ")[0]}
                    className="size-3"
                  />
                  {group}
                </span>
              }
            >
              {items.map((item) => (
                <ModelItem
                  key={item.id}
                  model={item}
                  selected={item.id === model.id}
                  onSelect={pick}
                />
              ))}
            </ModelSelectorGroup>
          ))}
        </ModelSelectorList>
        <p
          className={`bg-sidebar px-4 py-2.5 text-xs ${
            failedNames.length > 0
              ? "font-medium text-warning"
              : "text-muted-foreground"
          }`}
        >
          {failedNames.length > 0
            ? `No pudimos cargar ${failedNames.join(", ")}: revisa la clave en Configuración → Proveedores.`
            : `${models.length} modelos disponibles · conecta más en Configuración → Proveedores`}
        </p>
      </ModelSelectorContent>
    </ModelSelector>
  )
}

interface ModelItemProps {
  model: ModelInfo
  selected: boolean
  onSelect: (modelId: string) => void
  note?: string
}

function ModelItem({ model, selected, onSelect, note }: ModelItemProps) {
  const traits = [
    note ?? model.provider,
    model.contextLength ? `${formatContext(model.contextLength)} contexto` : "",
    model.vision ? "Ve imágenes" : "",
    model.reasoning ? "Razona" : ""
  ].filter(Boolean)

  return (
    <ModelSelectorItem
      value={`${model.name} ${model.provider} ${groupOf(model)} ${model.id}`}
      onSelect={() => onSelect(model.id)}
      data-checked={selected}
      className="gap-3 rounded-lg! px-2 py-2"
    >
      <ModelMark
        modelId={model.id}
        provider={model.provider}
        className="size-7 text-xs"
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <ModelSelectorName className="font-medium">
          {model.name}
        </ModelSelectorName>
        <span className="truncate text-xs text-muted-foreground">
          {traits.join(" · ")}
        </span>
      </span>
    </ModelSelectorItem>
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
