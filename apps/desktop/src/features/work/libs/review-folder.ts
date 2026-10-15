import "server-only"
import type { WorkPlace } from "../types"
import { workUser } from "./work-user"
import { placeFolder } from "./worktrees"

/**
 * La carpeta de un proyecto de la persona con sesión (`null` si no es suyo),
 * o la del worktree de la conversación si tiene uno.
 */
export async function reviewFolder(place: WorkPlace): Promise<string | null> {
  const userId = await workUser()
  if (!userId) return null
  return placeFolder(userId, place.projectId, place.threadId)
}
