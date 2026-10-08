"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/**
 * Borra un proyecto con sus documentos; sus conversaciones quedan fuera de todo
 * proyecto.
 */
export async function deleteProject(projectId: string): Promise<ActionResult> {
  const result = await api
    .delete<ActionResult>(`/projects/${projectId}`)
    .catch(apiError)
  revalidatePath(SITE.routes.projects, "layout")
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
