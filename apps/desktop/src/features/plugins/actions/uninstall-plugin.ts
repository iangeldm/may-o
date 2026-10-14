"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Desinstala un plugin: borra sus skills y conexiones de la cuenta. */
export async function uninstallPlugin(pluginId: string): Promise<ActionResult> {
  const result = await api
    .delete<ActionResult>(`/plugins/${pluginId}/install`)
    .catch(apiError)
  revalidatePath(SITE.routes.extensions, "layout")
  return result
}
