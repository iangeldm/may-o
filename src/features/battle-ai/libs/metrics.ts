import type { LaneResult, MetricKey } from "../types"

/** Tokens de salida por segundo desde el primer token (medido en el servidor). */
export function tokensPerSecond({
  firstTokenAt,
  finishedAt,
  outputTokens
}: {
  firstTokenAt: number | null
  finishedAt: number
  outputTokens: number
}): number | null {
  const writingMs = firstTokenAt === null ? 0 : finishedAt - firstTokenAt
  if (writingMs <= 0 || outputTokens <= 0) return null
  return outputTokens / (writingMs / 1000)
}

/** Tokens aproximados de un texto que aún se escribe (~4 caracteres cada uno). */
export function estimateTokens(text: string): number {
  return Math.round(text.length / 4)
}

// En estas métricas gana el número más alto; en las demás, el más bajo.
const HIGHER_WINS: MetricKey[] = ["tokensPerSecond"]
const KEYS: MetricKey[] = ["firstTokenMs", "totalMs", "tokensPerSecond", "cost"]

/**
 * El modelo que gana cada métrica, solo entre los que terminaron bien. Con
 * un solo modelo terminado, o con un empate en el mejor valor, no hay ganador.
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

/** 850 → "850 ms", 2400 → "2.4 s". */
export function formatMs(ms: number | null): string {
  if (ms === null) return "—"
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${(ms / 1000).toFixed(1)} s`
}

/** 42.37 → "42.4 tok/s". */
export function formatSpeed(tokensPerSecond: number | null): string {
  if (tokensPerSecond === null) return "—"
  return `${tokensPerSecond.toFixed(1)} tok/s`
}

/**
 * El puesto de cada modelo que terminó bien, por tiempo total (1 = el más
 * rápido). Los que fallaron o siguen corriendo no tienen puesto.
 */
export function placements(results: LaneResult[]): Record<string, number> {
  const ranked = results
    .filter((result) => result.status === "done" && result.totalMs !== null)
    .sort((a, b) => (a.totalMs ?? 0) - (b.totalMs ?? 0))
  return Object.fromEntries(
    ranked.map((result, index) => [result.modelId, index + 1])
  )
}
