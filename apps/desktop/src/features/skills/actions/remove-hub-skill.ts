"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Quita de tu cuenta una skill del Skills Hub. */
export async function removeHubSkill(id: string): Promise<ActionResult> {
  const result = await api
    .delete<ActionResult>(`/skills/hub/${id}`)
    .catch(apiError)
  revalidatePath(SITE.routes.extensions, "layout")
  return result
}
