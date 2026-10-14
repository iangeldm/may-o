"use server"

import { listCustomCommands } from "@may-o/agent"
import { getProject, isValidId, workStore } from "../libs/local-store"
import { workUser } from "../libs/work-user"

/**
 * Los comandos propios para el menú «/» de Work: los personales
 * (<datos>/commands/) y los del proyecto (.mayo/commands/).
 */
export async function getWorkCommands(
  projectId: string | null
): Promise<{ command: string; description: string }[]> {
  const userId = await workUser()
  if (!userId) return []
  const project =
    projectId && isValidId(projectId)
      ? await getProject(userId, projectId)
      : null
  return listCustomCommands(
    workStore(userId).dataDir,
    project?.folder ?? null
  ).map((item) => ({
    command: item.name,
    description: item.argumentHint
      ? `${item.description} · ${item.argumentHint}`
      : item.description
  }))
}
