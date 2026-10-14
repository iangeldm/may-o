import type { LanguageModelUsage, UIMessage } from "ai"
import type { SpeedFacts } from "@/libs/ai/speed"

/*
 * Copia de may-o-desktop/src/features/chat/types.ts (solo lo que usa el
 * servidor). El formato de los mensajes es el contrato con los clientes: si
 * cambia allá, cambia aquí.
 */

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
export type PermissionMode = "manual" | "auto"

/** Una conversación guardada: su proyecto y su modo de permisos. */
export interface ChatDetail {
  id: string
  title: string
  projectId: string | null
  permissionMode: PermissionMode
}
