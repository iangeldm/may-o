import type { ComponentType, ReactNode } from "react"
import type {
  DynamicToolUIPart,
  FileUIPart,
  LanguageModelUsage,
  ToolUIPart,
  UIMessage
} from "ai"
import type { ModelInfo } from "@/libs/ai/models"

/** Mensaje del chat. Cada respuesta lleva su modelo, uso de tokens y costo. */
export type ChatMessage = UIMessage<{
  model?: string
  usage?: LanguageModelUsage
  /** En dólares; `null` si el proveedor no lo informa. */
  cost?: number | null
}>

/** El proyecto al que pertenece una conversación. */
export interface ChatProject {
  id: string
  name: string
}

export interface ChatSummary {
  id: string
  title: string
  /** `null` si la conversación no está en un proyecto. */
  project: ChatProject | null
}

export interface QueuedMessage {
  id: string
  text: string
  files: FileUIPart[]
  /** La skill pedida con "/comando" al escribirlo, si la hay. */
  skillId?: string
}

/** Un comando "/" del cuadro de texto (viene de las skills). */
export interface ChatCommand {
  id: string
  command: string
  name: string
  description: string
}

/** El estado del botón "Leer en voz alta". */
export interface ReadAloud {
  speakingId: string | null
  error: string
  /** Lee esa respuesta; si ya sonaba, la calla. */
  toggle: (id: string, text: string) => void
  stop: () => void
}

/** Lo que recibe el panel de la llamada de voz. */
interface VoiceCallProps {
  /** La IA está respondiendo. */
  busy: boolean
  /** La última respuesta (se lee mientras se escribe). */
  answer?: { id: string; text: string }
  error?: string
  onSend: (text: string) => void
  onStop: () => void
  onEnd: () => void
}

/**
 * Los enchufes del chat: lo que necesita de otras features. El chat solo
 * dice qué forma tienen; un conector (`src/connectors`) los llena.
 */
export interface ChatPlugs {
  /** Una herramienta usada y su tarjeta de permiso (feature tools). */
  ToolCall: ComponentType<{
    part: ToolUIPart | DynamicToolUIPart
    onApproval?: (approvalId: string, approved: boolean) => void
  }>
  /** Dictar, hablar con la IA y elegir micrófono (feature voice). */
  VoiceControls: ComponentType<{
    onTranscript: (text: string) => void
    onListeningChange: (listening: boolean) => void
    onStartCall: () => void
  }>
  /** El panel de la llamada, en lugar del cuadro de texto (feature voice). */
  VoiceCall: ComponentType<VoiceCallProps>
  /** El aviso de la respuesta que se está leyendo (feature voice). */
  ReadAloudBar: ComponentType<{ readAloud: ReadAloud }>
  /** El estado de "Leer en voz alta" (feature voice). */
  useReadAloud: () => ReadAloud
  /** Los comandos "/" disponibles (feature skills). */
  loadCommands: () => Promise<ChatCommand[]>
}

/** Lo que el marco de la app (sidebar, menú, modelos) le da al chat. */
export interface ChatShell {
  models: ModelInfo[]
  failedProviders: string[]
  /** `true` hasta que llega la lista de modelos. */
  modelsLoading: boolean
  chats: ChatSummary[]
  projects: ChatProject[]
  moveToTop: (id: string, title: string, project?: ChatProject | null) => void
  rename: (id: string, title: string) => Promise<string | undefined>
  remove: (id: string) => Promise<string | undefined>
  /** Mete una conversación en un proyecto (o la saca con `null`). */
  moveChat: (
    id: string,
    projectId: string | null
  ) => Promise<string | undefined>
  openSidebar: () => void
  openSettings: (tab: "providers") => void
}

/** El marco que envuelve al chat (lo pone el conector). */
export interface ChatFrameProps {
  /** La conversación abierta (se resalta en el sidebar). */
  activeChatId?: string
  onNewChat?: () => void
  /** Tras borrar una conversación (p. ej. para salir de la abierta). */
  onChatDeleted?: (id: string) => void
  children: (shell: ChatShell) => ReactNode
}
