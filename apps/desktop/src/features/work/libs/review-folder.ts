import "server-only"
import { getProject, isValidId } from "./local-store"
import { workUser } from "./work-user"

/** La carpeta de un proyecto de la persona con sesión (`null` si no es suyo). */
export async function reviewFolder(projectId: string): Promise<string | null> {
  if (!isValidId(projectId)) return null
  const userId = await workUser()
  if (!userId) return null
  return (await getProject(userId, projectId))?.folder ?? null
}
