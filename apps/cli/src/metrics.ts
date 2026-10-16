/*
 * Lo que cuesta la conversación de esta sesión: tokens que entraron y que
 * salieron, cuánto del contexto está en uso, dólares y la velocidad de la
 * última respuesta. Puro (sin Ink ni red): la TUI lo suma por turno y lo
 * dibuja. Los dólares salen de lo que reporta el proveedor (OpenRouter) o del
 * precio por millón de la caché de /models; sin precio no se inventa nada.
 */

export interface SessionMetrics {
  /** Tokens que entraron (lo que se envió al modelo), sumados por turno. */
  input: number
  /** Tokens que salieron (lo que escribió el modelo), sumados por turno. */
  output: number
  /** Dólares de la sesión, o `null` si no se conoce el precio. */
  cost: number | null
  /** Tokens en uso de la ventana de contexto (el último paso). */
  context: number
  /** Tokens por segundo de la última respuesta, o `null`. */
  speed: number | null
}

export const EMPTY_METRICS: SessionMetrics = {
  input: 0,
  output: 0,
  cost: null,
  context: 0,
  speed: null
}

interface UsageLike {
  inputTokens?: number | undefined
  outputTokens?: number | undefined
  totalTokens?: number | undefined
}

export interface TurnMetricsInput {
  usage: UsageLike | null
  /** El último paso del turno: lo que ocupa hoy el contexto. */
  lastStep?: UsageLike | null
  /** Dólares que reportó el proveedor. */
  cost?: number | null
  /** Dólares por millón de tokens del modelo, si se conocen. */
  pricing?: { input: number; output: number } | null
  /** Cuando llegó el primer texto y cuando terminó el turno (ms). */
  firstTokenAt?: number | null
  finishedAt?: number
}

/** Dólares por tokens y precio por millón. */
export function priceOf(
  usage: UsageLike,
  pricing: { input: number; output: number }
) {
  return (
    ((usage.inputTokens ?? 0) * pricing.input +
      (usage.outputTokens ?? 0) * pricing.output) /
    1e6
  )
}

/** Tokens por segundo sin contar la espera del primer texto; `null` si no se puede medir. */
export function tokensPerSecond(
  outputTokens: number,
  firstTokenAt: number | null | undefined,
  finishedAt: number
) {
  if (firstTokenAt == null || outputTokens <= 0) return null
  const seconds = (finishedAt - firstTokenAt) / 1000
  // Menos de un instante: el número no significaría nada.
  if (seconds < 0.2) return null
  return outputTokens / seconds
}

/** Suma un turno a las métricas de la sesión. */
export function addTurn(
  metrics: SessionMetrics,
  turn: TurnMetricsInput
): SessionMetrics {
  const usage = turn.usage
  if (!usage) return metrics
  const input = usage.inputTokens ?? 0
  const output = usage.outputTokens ?? 0
  const spent =
    turn.cost ?? (turn.pricing ? priceOf(usage, turn.pricing) : null)
  return {
    input: metrics.input + input,
    output: metrics.output + output,
    cost: spent === null ? metrics.cost : (metrics.cost ?? 0) + spent,
    context: turn.lastStep?.inputTokens ?? input ?? metrics.context,
    speed:
      tokensPerSecond(
        output,
        turn.firstTokenAt,
        turn.finishedAt ?? Date.now()
      ) ?? metrics.speed
  }
}

/** 950 → «950», 12 345 → «12,3k», 1 250 000 → «1,25M». */
export function compact(value: number) {
  if (value < 1000) return String(Math.round(value))
  if (value < 1_000_000) {
    const k = value / 1000
    return `${(k >= 100 ? Math.round(k) : Math.round(k * 10) / 10).toLocaleString("es-CO")}k`
  }
  return `${(Math.round((value / 1_000_000) * 100) / 100).toLocaleString("es-CO")}M`
}

/** «$0,034», «$1,20»; menos de un centavo se ve igual de claro. */
export function dollars(value: number) {
  const digits = value < 0.01 ? 4 : value < 1 ? 3 : 2
  return `$${value.toLocaleString("es-CO", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  })}`
}

/** «ctx 12,3k/200k (6%)»; sin ventana conocida, solo lo usado. */
export function contextText(used: number, window: number) {
  if (used <= 0) return null
  if (window <= 0) return `ctx ${compact(used)}`
  const percent = Math.min(100, Math.round((used / window) * 100))
  return `ctx ${compact(used)}/${compact(window)} (${percent}%)`
}

/** Las partes de la línea compacta, en orden; las que no se conocen no salen. */
export function metricParts(metrics: SessionMetrics, window: number): string[] {
  if (metrics.input + metrics.output === 0) return []
  const parts = [`↑${compact(metrics.input)} ↓${compact(metrics.output)}`]
  const context = contextText(metrics.context, window)
  if (context) parts.push(context)
  if (metrics.cost !== null) parts.push(dollars(metrics.cost))
  if (metrics.speed !== null) parts.push(`${Math.round(metrics.speed)} tok/s`)
  return parts
}
