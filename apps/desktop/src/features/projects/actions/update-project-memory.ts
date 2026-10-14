"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Guarda la memoria editada a mano (`.bind(null, projectId)`). Vacía = olvidar todo. */
export async function updateProjectMemory(
  projectId: string,
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const result = await api
    .patch<ActionResult>(
      `/projects/${projectId}/memory`,
      Object.fromEntries(formData)
    )
    .catch(apiError)
  revalidatePath(SITE.routes.projects, "layout")
  return result
}
