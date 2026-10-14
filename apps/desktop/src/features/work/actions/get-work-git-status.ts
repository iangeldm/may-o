"use server"

import { readGitStatus } from "../libs/git-status"
import { getProject, isValidId } from "../libs/local-store"
import { workUser } from "../libs/work-user"
import type { WorkGitStatus } from "../types"

/** La rama y los cambios de la carpeta del proyecto (`null`: no es un repo). */
export async function getWorkGitStatus(
  projectId: string
): Promise<WorkGitStatus | null> {
  if (!isValidId(projectId)) return null
  const userId = await workUser()
  if (!userId) return null
  const project = await getProject(userId, projectId)
  return project ? readGitStatus(project.folder) : null
}
