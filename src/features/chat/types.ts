import type { FileUIPart, LanguageModelUsage, UIMessage } from "ai"
import type { Profile } from "@/types/profile"

/** Mensaje del chat. Cada respuesta lleva su modelo, uso de tokens y costo. */
export type ChatMessage = UIMessage<{
  model?: string
  usage?: LanguageModelUsage
  /** En dólares; `null` si el proveedor no lo informa. */
  cost?: number | null
}>

export interface ChatProject {
  id: string
  name: string
}

/** Lo que carga toda página privada para su marco (`loadShell`). */
export interface ShellData {
  profile: Profile
  chats: ChatSummary[]
  projects: ChatProject[]
}

export interface ChatSummary {
  id: string
  title: string
  project: ChatProject | null
}

export interface QueuedMessage {
  id: string
  text: string
  files: FileUIPart[]
  /** La skill pedida con "/comando" al escribirlo, si la hay. */
  skillId?: string
}
