import type { FileUIPart, LanguageModelUsage, UIMessage } from "ai"

/** Mensaje del chat. Cada respuesta lleva su modelo, uso de tokens y costo. */
export type ChatMessage = UIMessage<{
  model?: string
  usage?: LanguageModelUsage
  /** En dólares; `null` si el proveedor no lo informa. */
  cost?: number | null
}>

export interface ChatSummary {
  id: string
  title: string
}

export interface QueuedMessage {
  id: string
  text: string
  files: FileUIPart[]
}
