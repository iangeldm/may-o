// Copiado de may-o/src/libs/ai/model-visibility.ts (scripts/sync-shared.mjs). No editar aquí.
import { DEFAULT_MODEL, type ModelInfo } from "@/libs/ai/models"

// Qué modelos se ven al elegir uno (Configuración → Modelos).

/** Los que no están ocultos. Si se ocultaron todos, queda el automático. */
export function visibleModels(
  models: ModelInfo[],
  hidden: string[]
): ModelInfo[] {
  if (hidden.length === 0) return models
  const hiddenIds = new Set(hidden)
  const visible = models.filter((model) => !hiddenIds.has(model.id))
  return visible.length > 0 ? visible : [DEFAULT_MODEL]
}

/** Los modelos agrupados por el servicio con cuya clave se usan, en su orden. */
export function groupBySource(
  models: ModelInfo[]
): { source: ModelInfo["source"]; models: ModelInfo[] }[] {
  const groups = new Map<ModelInfo["source"], ModelInfo[]>()
  for (const model of models) {
    groups.set(model.source, [...(groups.get(model.source) ?? []), model])
  }
  return [...groups].map(([source, items]) => ({ source, models: items }))
}
