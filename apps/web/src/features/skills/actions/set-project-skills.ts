"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Las skills que usa un proyecto: reemplaza la lista entera por `skillIds`. */
export async function setProjectSkills(
  projectId: string,
  skillIds: string[]
): Promise<ActionResult> {
  const result = await api
    .put<ActionResult>(`/projects/${projectId}/skills`, { skillIds })
    .catch(apiError)
  revalidatePath(SITE.routes.projects, "layout")
  return result
}
