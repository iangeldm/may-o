import type { ReactNode } from "react"
import type { FileUIPart, LanguageModelUsage, UIMessage } from "ai"
import type { ChatSummary } from "@/features/shell"
import type { Effort } from "@/libs/ai/efforts"
import type { ModelInfo } from "@/libs/ai/models"
import type { SpeedFacts } from "@/libs/ai/speed"

/**
 * Lo que se sabe de una respuesta: quién la escribió, cuándo, cuánto costó y
 * qué tan rápido (las cifras se miden donde se escribe).
 */
export interface AnswerFacts extends Partial<SpeedFacts> {
  model?: string
  usage?: LanguageModelUsage
  /** En dólares; `null` si el proveedor no lo informa. */
  cost?: number | null
  /** Cuándo se escribió (ISO): la fecha corta bajo cada mensaje. */
  createdAt?: string
}

/** Una respuesta anterior a la misma pregunta: al regenerar se guarda aquí. */
export interface AnswerVersion extends AnswerFacts {
  parts: UIMessage["parts"]
}

/** Mensaje del chat. Cada respuesta lleva su modelo, uso de tokens y costo. */
export type ChatMessage = UIMessage<
  AnswerFacts & {
    /** Las respuestas anteriores (de la más vieja a la más nueva), si se regeneró. */
    versions?: AnswerVersion[]
    /** Pasado el 80% del límite de gasto: el aviso que se ve bajo la respuesta. */
    spendWarning?: string
  }
>

/** Cómo se pidió una respuesta: una pregunta nueva o regenerar la última. */
export type TurnTrigger = "submit-message" | "regenerate-message"

/**
 * Cuándo pide permiso la IA en esta conversación: "manual" sigue lo que dice
 * cada conexión; "auto" usa las herramientas sin preguntar.
 */
export type PermissionMode = "manual" | "auto" | "plan"

/** Una conversación abierta: lo del sidebar y su modo de permisos. */
export interface ChatDetail extends ChatSummary {
  permissionMode: PermissionMode
}

/**
 * Otra casa para la conversación (Work y «Mayo · voz», guardadas en el
 * equipo): adónde se pide la respuesta, su URL, su encabezado y cómo se
 * guarda lo que cambia. Sin esto, es una conversación del chat.
 */
/** Lo que el espacio necesita de la conversación para su encabezado y su barra. */
export interface ConversationInfo {
  messages: ChatMessage[]
  /** El contexto del modelo elegido, en tokens. */
  maxTokens: number
  /** Responde o trabaja ahora mismo. */
  busy: boolean
}

export interface ConversationSpace {
  /** La ruta que responde (en vez de /api/chat). */
  api: string
  /** Base de la URL de la conversación (en vez de /chat). */
  path: string
  /** Lo que va en cada envío (p. ej. el proyecto de una conversación nueva). */
  body: Record<string, unknown>
  header: (info: ConversationInfo) => ReactNode
  /** Encima del cuadro de texto (p. ej. la carpeta, la rama y los cambios). */
  composerTop?: (info: ConversationInfo) => ReactNode
  /** Debajo de todo, a lo ancho de la conversación (la terminal de Work). */
  bottom?: ReactNode
  /** A la derecha de la conversación (la revisión de Work). */
  side?: (info: ConversationInfo) => ReactNode
  /** «Volver aquí» en tus mensajes (Work: historia y archivos). */
  rewind?: ConversationRewind
  /** «Bifurcar» en las respuestas: una conversación nueva hasta ahí. */
  fork?: (messageId: string) => Promise<{ error?: string }>
  savePermissionMode: (mode: PermissionMode) => Promise<{ error?: string }>
  /** Terminó una respuesta (para subirla en su sidebar). */
  onFinished: (chatId: string, title: string) => void
  /** El nombre mientras la IA lo escribe. */
  showTitle: (chatId: string, title: string) => void
  /** La pantalla de una conversación nueva. */
  empty: { title: string; detail: ReactNode; suggestions: string[] }
  /** Adónde va lo que se escribe mientras responde (el agente lo recibe al vuelo). */
  steer?: string
  /** Ofrece el modo Plan en el selector de modo (Work, no la voz). */
  planMode?: boolean
  /** Comandos "/" propios de este espacio (además de las skills). */
  commands?: { command: string; description: string }[]
  /**
   * Los modelos que se ofrecen (en vez de los de Work). La instancia remota
   * pasa solo el de tu servidor: el modelo lo elige allá.
   */
  models?: ModelInfo[]
  /** El nombre es el inicio del primer mensaje (sin pedírselo a un modelo de aquí). */
  titleFromMessage?: boolean
}

/** Qué pasaría al volver a un mensaje tuyo. */
export interface RewindInfo {
  messages: number
  /** Cómo vuelven los archivos (`none`: no hay nada que volver). */
  mode: "git" | "checkpoints" | "none"
  changes: string[]
  notes: string[]
}

export interface ConversationRewind {
  preview: (messageId: string) => Promise<RewindInfo | { error: string }>
  apply: (
    messageId: string,
    withFiles: boolean
  ) => Promise<{ text: string } | { error: string }>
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
  /** `work`: la copia de una conversación de Work (el escritorio la sube). */
  kind?: "work"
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
