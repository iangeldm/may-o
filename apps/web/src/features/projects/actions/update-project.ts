"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Guarda solo los campos que trae el formulario (`.bind(null, projectId)`). */
export async function updateProject(
  projectId: string,
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const result = await api
    .patch<ActionResult>(`/projects/${projectId}`, Object.fromEntries(formData))
    .catch(apiError)
  revalidatePath(SITE.routes.projects, "layout")
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
