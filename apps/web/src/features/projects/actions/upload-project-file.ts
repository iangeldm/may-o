"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/**
 * Responde en cuanto el archivo está guardado; el servidor lo lee después
 * (texto → trozos → embeddings).
 */
export async function uploadProjectFile(
  projectId: string,
  formData: FormData
): Promise<ActionResult> {
  const result = await api
    .post<ActionResult>(`/projects/${projectId}/files`, formData)
    .catch(apiError)
  revalidatePath(SITE.routes.projects, "layout")
  return result
}
