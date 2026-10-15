"use server"

import { NO_SESSION } from "@/libs/session"
import { deleteProject, readIndex } from "../libs/local-store"
import { forgetWorkShares } from "../libs/work-shares"
import { workUser } from "../libs/work-user"
import { releaseWorktrees } from "../libs/worktrees"

/**
 * Borra el proyecto y sus conversaciones; la carpeta del equipo queda igual.
 * Sus worktrees sin cambios sin commit se quitan y los enlaces para
 * compartir de sus conversaciones se cortan.
 */
export async function deleteWorkProject(
  id: string
): Promise<{ error?: string }> {
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  const threadIds = (await readIndex(userId)).threads
    .filter((thread) => thread.projectId === id)
    .map((thread) => thread.id)
  await releaseWorktrees(userId, await deleteProject(userId, id))
  await forgetWorkShares(threadIds)
  return {}
}
