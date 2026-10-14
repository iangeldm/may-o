// Copiado de may-o/src/features/battle-ai/libs/metrics.ts (scripts/sync-shared.mjs). No editar aquí.
import { formatCost } from "@/libs/format"
import type { LaneResult, LaneStatus, MetricKey } from "../types"

/** Tokens aproximados de un texto que aún se escribe (~4 caracteres cada uno). */
export function estimateTokens(text: string): number {
  return Math.round(text.length / 4)
}

// En estas métricas gana el número más alto; en las demás, el más bajo.
const HIGHER_WINS: MetricKey[] = ["tokensPerSecond"]
const KEYS: MetricKey[] = ["firstTokenMs", "totalMs", "tokensPerSecond", "cost"]

/**
 * Ganador de cada métrica entre los que terminaron bien. Con un solo modelo o
 * con empate, no hay ganador.
 */
export function winners(
  results: LaneResult[]
): Partial<Record<MetricKey, string>> {
  const done = results.filter((result) => result.status === "done")
  const best: Partial<Record<MetricKey, string>> = {}
  if (done.length < 2) return best

  for (const key of KEYS) {
    const scored = done.filter((result) => result[key] !== null)
    if (scored.length < 2) continue
    const values = scored.map((result) => result[key] as number)
    const top = HIGHER_WINS.includes(key)
      ? Math.max(...values)
      : Math.min(...values)
    const leaders = scored.filter((result) => result[key] === top)
    if (leaders.length === 1) best[key] = leaders[0].modelId
  }
  return best
}

/**
 * Puesto por tiempo total (1 = el más rápido), solo de los que terminaron bien.
 */
export function placements(results: LaneResult[]): Record<string, number> {
  const ranked = results
    .filter((result) => result.status === "done" && result.totalMs !== null)
    .sort((a, b) => (a.totalMs ?? 0) - (b.totalMs ?? 0))
  return Object.fromEntries(
    ranked.map((result, index) => [result.modelId, index + 1])
  )
}

/** El carril aún espera o escribe (no terminó, ni falló, ni se detuvo). */
export function isRunning(status: LaneStatus | undefined): boolean {
  return status === "waiting" || status === "writing"
}

/** "—" mientras no hay costo, "Sin precio" si el proveedor no lo informa. */
export function costLabel(cost: number | null | undefined): string {
  if (cost === undefined) return "—"
  if (cost === null) return "Sin precio"
  return formatCost(cost)
}
