"use server"

import { NO_SESSION } from "@/libs/session"
import { isValidId } from "../libs/local-store"
import { workUser } from "../libs/work-user"
import { bringWorktree } from "../libs/worktrees"

/** Trae los cambios del worktree a la carpeta del proyecto, sin commit. */
export async function applyWorkWorktree(
  threadId: string
): Promise<{ files?: string[]; error?: string }> {
  if (!isValidId(threadId)) return { error: "Conversación no válida." }
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  return bringWorktree(userId, threadId).catch((error: unknown) => ({
    error:
      error instanceof Error
        ? error.message
        : "No se pudieron traer los cambios."
  }))
}
