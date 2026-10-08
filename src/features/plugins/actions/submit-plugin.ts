"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Envía una extensión propia (privada o rechazada) a revisión. */
export async function submitPlugin(pluginId: string): Promise<ActionResult> {
  const result = await api
    .post<ActionResult>(`/plugins/${pluginId}/submit`)
    .catch(apiError)
  revalidatePath(SITE.routes.extensions, "layout")
  return result
}
