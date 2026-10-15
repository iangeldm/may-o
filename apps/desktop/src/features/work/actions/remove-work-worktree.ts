"use server"

import { NO_SESSION } from "@/libs/session"
import { isValidId } from "../libs/local-store"
import { workUser } from "../libs/work-user"
import { dropWorktree } from "../libs/worktrees"

/**
 * Quita el worktree de la conversación (con sus cambios sin commit): desde
 * ahí el agente trabaja en la carpeta del proyecto.
 */
export async function removeWorkWorktree(
  threadId: string
): Promise<{ branch?: string; branchKept?: boolean; error?: string }> {
  if (!isValidId(threadId)) return { error: "Conversación no válida." }
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  return dropWorktree(userId, threadId).catch((error: unknown) => ({
    error:
      error instanceof Error ? error.message : "No se pudo quitar el worktree."
  }))
}
