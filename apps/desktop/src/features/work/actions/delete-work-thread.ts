"use server"

import { NO_SESSION } from "@/libs/session"
import { deleteThread, isValidId } from "../libs/local-store"
import { workUser } from "../libs/work-user"
import { releaseWorktrees } from "../libs/worktrees"

/**
 * Borra la conversación, sus mensajes y sus copias para deshacer. Su
 * worktree se quita si nadie más lo usa y no tiene cambios sin commit.
 */
export async function deleteWorkThread(
  id: string
): Promise<{ error?: string }> {
  if (!isValidId(id)) return { error: "Conversación no válida." }
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  const worktree = await deleteThread(userId, id)
  if (worktree) await releaseWorktrees(userId, [worktree])
  return {}
}
