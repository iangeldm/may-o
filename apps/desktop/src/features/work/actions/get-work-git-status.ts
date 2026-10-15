"use server"

import { readGitStatus } from "../libs/git-status"
import { reviewFolder } from "../libs/review-folder"
import type { WorkGitStatus, WorkPlace } from "../types"

/**
 * La rama y los cambios de la carpeta del proyecto, o de la del worktree de
 * la conversación (`null`: no es un repo).
 */
export async function getWorkGitStatus(
  place: WorkPlace
): Promise<WorkGitStatus | null> {
  const folder = await reviewFolder(place)
  return folder ? readGitStatus(folder) : null
}
