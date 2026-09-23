import type { Chat } from "@ai-sdk/react"
import type { LanguageModelUsage, UIMessage } from "ai"

/** La respuesta de un modelo; al terminar trae uso, costo y velocidad. */
export type BattleMessage = UIMessage<{
  model?: string
  usage?: LanguageModelUsage
  /** En dólares; `null` si el proveedor no lo informa. */
  cost?: number | null
  /** Tokens de salida por segundo, medidos en el servidor. */
  tokensPerSecond?: number | null
  /** Por qué paró ("length" = llegó al límite de tokens). */
  finishReason?: string
}>

/** Una ronda: el mismo prompt para todos los modelos elegidos. */
export interface BattleRun {
  id: string
  prompt: string
  /** Pide una página web en un solo documento HTML. */
  webMode: boolean
  /** Instrucciones avanzadas de la ronda (vacío = las de siempre). */
  instructions: string
  /** Los modelos que entraron en esta ronda, en orden. */
  modelIds: string[]
  /** El chat de cada modelo, ya enviado. */
  chats: Record<string, Chat<BattleMessage>>
  /** Cuándo se pulsó Pelear: el cronómetro de todos parte de aquí. */
  startedAt: number
}

export type LaneStatus =
  "idle" | "waiting" | "writing" | "done" | "stopped" | "error"

/** Lo que cada card le cuenta a la batalla (ganadores, análisis y tabla). */
export interface LaneResult {
  modelId: string
  status: LaneStatus
  firstTokenMs: number | null
  totalMs: number | null
  /** Desde el primer token de texto hasta el final. */
  respondingMs: number | null
  tokensPerSecond: number | null
  inputTokens: number | null
  outputTokens: number | null
  cost: number | null
}

/** Un punto de la gráfica: tokens de salida y costo a los `t` ms del inicio. */
export interface SeriesPoint {
  t: number
  tokens: number
  /** En dólares; `null` si aún no se sabe. */
  cost: number | null
  /** Aproximado (el modelo aún escribía). */
  estimated: boolean
}

/** Qué se ve en las cards: la respuesta, solo el código o la página. */
export type LaneView = "answer" | "code" | "preview"

/** Las métricas en las que se premia a un ganador. */
export type MetricKey = "firstTokenMs" | "totalMs" | "tokensPerSecond" | "cost"
