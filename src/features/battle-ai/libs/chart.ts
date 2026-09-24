import type { LaneResult, SeriesPoint } from "../types"
import { formatSpeed } from "./metrics"

/** Una línea de la gráfica: un modelo con sus puntos. */
export interface ChartSeries {
  id: string
  name: string
  color: string
  points: SeriesPoint[]
  /** Cómo le fue (para el estado y la velocidad del tooltip). */
  result?: LaneResult
}

/** Una línea vista en un instante `t` (bajo el mouse). */
export interface HoverItem extends ChartSeries {
  point: SeriesPoint
  t: number
}

/** Un tope redondo para el eje: 3.240 → 4.000. */
export function niceMax(value: number): number {
  const power = 10 ** Math.floor(Math.log10(value))
  const steps = [1, 2, 2.5, 5, 10]
  return (steps.find((step) => step * power >= value) ?? 10) * power
}

/** El primer rótulo del eje X va a la izquierda y el último a la derecha. */
export function axisAnchor(step: number): "start" | "middle" | "end" {
  if (step === 0) return "start"
  if (step === 1) return "end"
  return "middle"
}

/** ¿Ya había escrito algo en ese instante? */
export function hasWritten(item: HoverItem): boolean {
  return item.point.tokens > 0
}

/** ¿Ya había terminado en ese instante? */
function isOver(item: HoverItem): boolean {
  const end = item.points.at(-1)
  return item.result?.status === "done" && end !== undefined && item.t >= end.t
}

/** Qué hacía el modelo en ese instante. */
export function stateAt(item: HoverItem): string {
  if (isOver(item)) return "terminó"
  if (item.result?.status === "error" && !hasWritten(item)) return "falló"

  const first = item.result?.firstTokenMs
  const beforeFirstToken = first ? item.t < first : false
  if (!hasWritten(item) || beforeFirstToken) return "esperando"
  return "escribiendo"
}

/**
 * Tokens por segundo en ese instante, desde su primer token. Al terminar,
 * la velocidad exacta.
 */
export function speedAt(item: HoverItem): string {
  if (isOver(item) && item.result?.tokensPerSecond) {
    return formatSpeed(item.result.tokensPerSecond)
  }
  const first = item.result?.firstTokenMs
  if (!first || item.t <= first || item.point.tokens === 0) return "— tok/s"
  return "~" + formatSpeed(item.point.tokens / ((item.t - first) / 1000))
}

/**
 * Dónde va el nombre de cada línea: junto a su punto final, sin encimarse con
 * los demás (al menos 14 px de separación vertical). Las que siguen en 0
 * (esperando o fallidas) no llevan nombre: chocaría con el eje.
 */
export function endLabels(
  series: ChartSeries[],
  x: (t: number) => number,
  y: (tokens: number) => number
) {
  const placed: { id: string; name: string; x: number; y: number }[] = []
  for (const item of series) {
    const last = item.points.at(-1)
    if (last?.tokens) {
      placed.push({
        id: item.id,
        name: item.name,
        x: x(last.t),
        y: y(last.tokens)
      })
    }
  }
  placed.sort((a, b) => a.y - b.y)

  for (let index = 1; index < placed.length; index += 1) {
    placed[index].y = Math.max(placed[index].y, placed[index - 1].y + 14)
  }
  return placed.map((label) => ({ ...label, x: label.x - 8, y: label.y - 10 }))
}
