"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/**
 * Retira una extensión propia. Quienes la instalaron pierden sus skills y
 * conexiones (cascada).
 */
export async function deletePlugin(pluginId: string): Promise<ActionResult> {
  const result = await api
    .delete<ActionResult>(`/plugins/${pluginId}`)
    .catch(apiError)
  revalidatePath(SITE.routes.extensions, "layout")
  return result
}
