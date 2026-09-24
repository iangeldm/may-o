"use client"

import {
  ModelSelectorEmpty,
  ModelSelectorGroup,
  ModelSelectorInput,
  ModelSelectorItem,
  ModelSelectorList,
  ModelSelectorName
} from "@/components/ai-elements/model-selector"
import { BrandLogo } from "@/components/brand-logo"
import { ModelMark } from "@/components/models/model-mark"
import { DEFAULT_MODEL, type ModelInfo, formatContext } from "@/libs/ai/models"
import { PROVIDERS, findProvider } from "@/libs/ai/providers"

// Orden de los grupos: OpenRouter gratis, de pago y luego el catálogo.
const GROUP_ORDER = [
  "OpenRouter · Gratis",
  "OpenRouter · De pago",
  ...PROVIDERS.map((provider) => provider.name)
]

/** Grupo de un modelo: su servicio (OpenRouter separa gratis y de pago). */
function groupOf(model: ModelInfo): string {
  if (model.source === "openrouter") {
    return model.free ? "OpenRouter · Gratis" : "OpenRouter · De pago"
  }
  return findProvider(model.source)?.name ?? model.source
}

interface ModelListProps {
  models: ModelInfo[]
  failedProviders: string[]
  isSelected: (modelId: string) => boolean
  onSelect: (modelId: string) => void
}

/**
 * Buscador y lista de modelos agrupados por servicio, con lo que sabe hacer
 * cada uno. Va dentro de un `ModelSelectorContent`.
 */
export function ModelList({
  models,
  failedProviders,
  isSelected,
  onSelect
}: ModelListProps) {
  const groups = new Map<string, ModelInfo[]>()
  for (const item of models) {
    if (item.id === DEFAULT_MODEL.id) continue
    const group = groupOf(item)
    groups.set(group, [...(groups.get(group) ?? []), item])
  }
  const sortedGroups = [...groups.entries()].sort(
    ([a], [b]) => GROUP_ORDER.indexOf(a) - GROUP_ORDER.indexOf(b)
  )
  const hasAuto = models.some((item) => item.id === DEFAULT_MODEL.id)
  const failedNames = failedProviders.map((id) => findProvider(id)?.name ?? id)

  return (
    <>
      <ModelSelectorInput placeholder="Buscar modelo o proveedor…" />
      <ModelSelectorList className="max-h-[min(26rem,60dvh)]">
        <ModelSelectorEmpty>Ningún modelo coincide.</ModelSelectorEmpty>

        {hasAuto && (
          <ModelSelectorGroup heading="Recomendado">
            <ModelItem
              model={DEFAULT_MODEL}
              selected={isSelected(DEFAULT_MODEL.id)}
              onSelect={onSelect}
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
                selected={isSelected(item.id)}
                onSelect={onSelect}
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
    </>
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
    model.reasoning ? "Razona" : "",
    model.tools ? "Usa herramientas" : ""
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
