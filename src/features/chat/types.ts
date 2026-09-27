import type { FileUIPart, LanguageModelUsage, UIMessage } from "ai"
import type { ChatSummary } from "@/features/shell"
import type { Effort } from "@/libs/ai/efforts"
import type { ModelInfo } from "@/libs/ai/models"

/** Mensaje del chat. Cada respuesta lleva su modelo, uso de tokens y costo. */
export type ChatMessage = UIMessage<{
  model?: string
  usage?: LanguageModelUsage
  /** En dólares; `null` si el proveedor no lo informa. */
  cost?: number | null
  /** Cuándo se escribió (ISO): la fecha corta bajo cada mensaje. */
  createdAt?: string
}>

/**
 * Cuándo pide permiso la IA en esta conversación: "manual" sigue lo que dice
 * cada conexión; "auto" usa las herramientas sin preguntar.
 */
export type PermissionMode = "manual" | "auto"

/** Una conversación abierta: lo del sidebar y su modo de permisos. */
export interface ChatDetail extends ChatSummary {
  permissionMode: PermissionMode
}

/** El modelo elegido y cómo cambiarlo: lo comparten el cuadro de texto y su selector. */
export interface ModelChoice {
  models: ModelInfo[]
  failedProviders: string[]
  model: ModelInfo
  onModelChange: (modelId: string) => void
  effort: Effort
  onEffortChange: (effort: Effort) => void
}

export interface QueuedMessage {
  id: string
  text: string
  files: FileUIPart[]
  /** La skill pedida con "/comando" al escribirlo, si la hay. */
  skillId?: string
}
