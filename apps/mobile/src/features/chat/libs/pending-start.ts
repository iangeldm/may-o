// Copiado de may-o/src/features/chat/libs/pending-start.ts (scripts/sync-shared.mjs). No editar aquí.
import type { FileUIPart } from "ai"
import type { Effort } from "@/libs/ai/efforts"

/** El primer mensaje de una conversación que se empezó fuera del chat. */
export interface PendingStart {
  projectId: string
  text: string
  files: FileUIPart[]
  skillId?: string
  modelId: string
  effort: Effort
}

/*
 * Guardado en memoria: la página del proyecto lo deja aquí y navega a
 * /chat; el chat lo lee al abrir y lo envía. Vive mientras la pestaña no se
 * recargue (así caben los archivos adjuntos, que no entran en una URL).
 */
let pending: PendingStart | null = null

export function savePendingStart(start: PendingStart) {
  pending = start
}

/** El mensaje pendiente de ese proyecto, si hay. No lo borra. */
export function peekPendingStart(projectId: string | undefined) {
  if (!pending || pending.projectId !== projectId) return null
  return pending
}

export function clearPendingStart() {
  pending = null
}
