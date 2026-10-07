// Copiado de may-o/src/features/chat/libs/limit-tools.ts (scripts/sync-shared.mjs). No editar aquí.
import type { ToolSet } from "ai"

/**
 * Deja como mucho `max` herramientas sin partir un conector: las de
 * "<conexión>__<herramienta>" entran todas juntas o ninguna. Si el modelo
 * viera solo algunas, intentaría usar las que faltan. `left` son los
 * conectores que no cupieron.
 */
export function limitTools(
  tools: ToolSet,
  max: number
): { tools: ToolSet; left: string[] } {
  const groups = new Map<string, [string, ToolSet[string]][]>()
  for (const [name, tool] of Object.entries(tools)) {
    const group = name.includes("__") ? name.split("__")[0] : name
    groups.set(group, [...(groups.get(group) ?? []), [name, tool]])
  }

  const kept: [string, ToolSet[string]][] = []
  const left: string[] = []
  for (const [group, entries] of groups) {
    if (kept.length + entries.length <= max) kept.push(...entries)
    else left.push(group)
  }

  return { tools: Object.fromEntries(kept), left }
}
