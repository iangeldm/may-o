"use server"

import { rewindThread } from "../libs/rewind"
import { workUser } from "../libs/work-user"

/**
 * Vuelve a ese mensaje tuyo: lo quita junto con lo que siguió y, si
 * `withFiles`, deja los archivos como antes de ese turno.
 */
export async function rewindWorkThread(
  threadId: string,
  messageId: string,
  withFiles: boolean
): Promise<{ text: string; restored: number } | { error: string }> {
  const userId = await workUser()
  if (!userId) return { error: "Inicia sesión otra vez." }
  // Sin revalidatePath: refrescaría la página y se perdería el texto que
  // vuelve al cuadro (Actividad se lee de nuevo al abrirla).
  return rewindThread(userId, threadId, messageId, withFiles === true).catch(
    (error: unknown) => ({
      error: error instanceof Error ? error.message : "No se pudo volver."
    })
  )
}
