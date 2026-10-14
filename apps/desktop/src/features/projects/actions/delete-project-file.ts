"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Borra un documento del proyecto (sus trozos se borran en cascada). */
export async function deleteProjectFile(fileId: string): Promise<ActionResult> {
  const result = await api
    .delete<ActionResult>(`/projects/files/${fileId}`)
    .catch(apiError)
  revalidatePath(SITE.routes.projects, "layout")
  return result
}
