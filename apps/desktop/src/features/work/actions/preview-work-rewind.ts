"use server"

import { previewRewind } from "../libs/rewind"
import { workUser } from "../libs/work-user"
import type { RewindPreview } from "../types"

/** Qué pasaría al volver a ese mensaje tuyo (mensajes y archivos). */
export async function previewWorkRewind(
  threadId: string,
  messageId: string
): Promise<RewindPreview | { error: string }> {
  const userId = await workUser()
  if (!userId) return { error: "Inicia sesión otra vez." }
  return previewRewind(userId, threadId, messageId).catch((error: unknown) => ({
    error: error instanceof Error ? error.message : "No se pudo revisar."
  }))
}
