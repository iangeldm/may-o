"use server"

import { NO_SESSION } from "@/libs/supabase/session"
import { deleteProject } from "../libs/local-store"
import { workUser } from "../libs/work-user"

/** Borra el proyecto y sus conversaciones; la carpeta del equipo queda igual. */
export async function deleteWorkProject(
  id: string
): Promise<{ error?: string }> {
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  await deleteProject(userId, id)
  return {}
}
