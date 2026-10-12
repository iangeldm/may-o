"use server"

import { stat } from "node:fs/promises"
import path from "node:path"
import { undoLast } from "@/agent/snapshot/checkpoints"
import { sendToRecycleBin } from "@/agent/tools/shell/system"
import { NO_SESSION } from "@/libs/session"
import { isValidId, userDir } from "../libs/local-store"
import { workUser } from "../libs/work-user"
import type { UndoPreview } from "../types"

/**
 * Devuelve los archivos y carpetas a como estaban antes del último turno que
 * cambió algo. Lo que se quita va a la Papelera (nada se borra para siempre).
 */
export async function undoWorkTurn(
  threadId: string
): Promise<{ undone?: UndoPreview; error?: string }> {
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  if (!isValidId(threadId)) return { error: "Conversación no válida." }

  const undone = await undoLast(
    path.join(userDir(userId), "checkpoints", threadId),
    async (target) => {
      const info = await stat(target)
      await sendToRecycleBin(target, info.isDirectory())
    }
  )
  return undone ? { undone } : { error: "No hay cambios para deshacer." }
}
