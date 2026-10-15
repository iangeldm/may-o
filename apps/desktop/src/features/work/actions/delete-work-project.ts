"use server"

import { NO_SESSION } from "@/libs/session"
import { deleteProject } from "../libs/local-store"
import { workUser } from "../libs/work-user"
import { releaseWorktrees } from "../libs/worktrees"

/**
 * Borra el proyecto y sus conversaciones; la carpeta del equipo queda igual.
 * Sus worktrees sin cambios sin commit se quitan.
 */
export async function deleteWorkProject(
  id: string
): Promise<{ error?: string }> {
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  await releaseWorktrees(userId, await deleteProject(userId, id))
  return {}
}
