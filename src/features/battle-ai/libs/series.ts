import type { ModelInfo } from "@/features/chat"
import type { SeriesPoint } from "../types"

/** Tope de puntos por línea: más no se ven y hacen lenta la gráfica. */
export const MAX_POINTS = 80

/** Donde empieza cada línea: 0 tokens a los 0 ms. */
export const START_POINT: SeriesPoint = {
  t: 0,
  tokens: 0,
  cost: null,
  estimated: true
}

/**
 * El color de un modelo en la batalla: su posición en la ronda elige uno de
 * los 8 colores de gráfica (`--series-1…8` en globals.css). El color sigue al
 * modelo, no a su puesto: quitar uno no repinta a los demás en la ronda.
 */
export function seriesColor(index: number): string {
  return `var(--series-${(index % 8) + 1})`
}

/**
 * Costo aproximado mientras escribe, con los precios por token del modelo.
 * `null` si el servicio no publica precios (se sabrá al terminar).
 */
export function liveCost(
  pricing: ModelInfo["pricing"],
  inputTokens: number,
  outputTokens: number
): number | null {
  if (!pricing) return null
  return inputTokens * pricing.input + outputTokens * pricing.output
}

/** Suma un punto solo si los tokens cambiaron (si no, la misma lista). */
export function addPoint(
  points: SeriesPoint[],
  point: SeriesPoint
): SeriesPoint[] {
  if (points.at(-1)?.tokens === point.tokens) return points
  return [...points, point]
}

/**
 * Cierra la línea con los tokens y el costo exactos. Mientras escribía se
 * estimaron (4 letras ≈ 1 token), así que se reescala toda la línea para que
 * termine justo en el número real sin dar un salto al final; el costo de
 * cada punto pasa a ser la parte proporcional del costo final.
 */
export function closeSeries(
  points: SeriesPoint[],
  t: number,
  exact: number,
  exactCost: number | null
): SeriesPoint[] {
  const last = points.at(-1) ?? START_POINT
  if (!last.estimated && last.tokens === exact) return points
  const scale = last.tokens > 0 ? exact / last.tokens : 1
  const costOf = (tokens: number) =>
    exactCost === null ? null : exactCost * (exact > 0 ? tokens / exact : 1)
  const scaled = points.map((point) => {
    const tokens = Math.round(point.tokens * scale)
    return { t: point.t, tokens, cost: costOf(tokens), estimated: false }
  })
  if (last.tokens > 0) return scaled
  return [
    ...scaled,
    { t: Math.max(t, last.t), tokens: exact, cost: exactCost, estimated: false }
  ]
}

/**
 * Deja la línea en `max` puntos repartidos parejo, siempre con el primero y
 * el último. Si ya cabe, devuelve la misma lista.
 */
export function downsample(
  points: SeriesPoint[],
  max = MAX_POINTS
): SeriesPoint[] {
  if (points.length <= max) return points
  const step = (points.length - 1) / (max - 1)
  return Array.from(
    { length: max },
    (_, index) => points[Math.round(index * step)]
  )
}

/**
 * El punto de una línea en el instante `t`, sobre el trazo que se dibuja
 * (entre dos puntos, la parte proporcional). Pasado el final, el último.
 */
export function pointAt(
  points: SeriesPoint[],
  t: number
): SeriesPoint | undefined {
  const after = points.findIndex((point) => point.t > t)
  if (after === -1) return points.at(-1)
  if (after === 0) return undefined
  const from = points[after - 1]
  const to = points[after]
  const share = (t - from.t) / (to.t - from.t)
  const between = (a: number, b: number) => a + (b - a) * share
  return {
    t,
    tokens: Math.round(between(from.tokens, to.tokens)),
    cost:
      from.cost === null || to.cost === null
        ? null
        : between(from.cost, to.cost),
    estimated: from.estimated || to.estimated
  }
}
