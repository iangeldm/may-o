"use server"

import { forkThread } from "../libs/rewind"
import { workUser } from "../libs/work-user"

/** Una conversación nueva con la historia hasta esa respuesta. */
export async function forkWorkThread(
  threadId: string,
  messageId: string
): Promise<{ id: string } | { error: string }> {
  const userId = await workUser()
  if (!userId) return { error: "Inicia sesión otra vez." }
  return forkThread(userId, threadId, messageId).catch((error: unknown) => ({
    error: error instanceof Error ? error.message : "No se pudo bifurcar."
  }))
}
