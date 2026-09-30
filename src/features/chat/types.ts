import type { FileUIPart, LanguageModelUsage, UIMessage } from "ai"
import type { ChatSummary } from "@/features/shell"
import type { Effort } from "@/libs/ai/efforts"
import type { ModelInfo } from "@/libs/ai/models"

/** Una respuesta anterior a la misma pregunta: al regenerar se guarda aquí. */
export interface AnswerVersion {
  parts: UIMessage["parts"]
  model?: string
  usage?: LanguageModelUsage
  cost?: number | null
  createdAt?: string
  /** Cuánto tardó en empezar a escribir y en terminar (ms), medido en el servidor. */
  firstTokenMs?: number | null
  durationMs?: number
  tokensPerSecond?: number | null
}

/** Mensaje del chat. Cada respuesta lleva su modelo, uso de tokens y costo. */
export type ChatMessage = UIMessage<{
  model?: string
  usage?: LanguageModelUsage
  /** En dólares; `null` si el proveedor no lo informa. */
  cost?: number | null
  /** Cuándo se escribió (ISO): la fecha corta bajo cada mensaje. */
  createdAt?: string
  /** Cuánto tardó en empezar a escribir y en terminar (ms), medido en el servidor. */
  firstTokenMs?: number | null
  durationMs?: number
  tokensPerSecond?: number | null
  /** Las respuestas anteriores (de la más vieja a la más nueva), si se regeneró. */
  versions?: AnswerVersion[]
  /** Pasado el 80% del límite de gasto: el aviso que se ve bajo la respuesta. */
  spendWarning?: string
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

/** Una conversación encontrada; `snippet` es el texto del mensaje que coincide. */
export interface ChatSearchResult {
  id: string
  title: string
  projectName: string | null
  snippet: string | null
  archived: boolean
}

export interface ArchivedChat {
  id: string
  title: string
  archivedAt: string
}

/** Una conversación abierta por su enlace público (solo lectura). */
export interface SharedChat {
  title: string
  updatedAt: string
  messages: ChatMessage[]
}

/** Un mensaje en texto, como se exporta o se importa de otra app. */
export interface PlainMessage {
  role: "user" | "assistant"
  text: string
  createdAt: string
  /** Quién respondió ("openrouter:…", o "import:ChatGPT" si vino de otra app). */
  model?: string
}

/** Una conversación en texto: la que se exporta y la que llega al importar. */
export interface PlainChat {
  title: string
  createdAt: string
  project?: string | null
  messages: PlainMessage[]
}
