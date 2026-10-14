"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/**
 * Guarda la lista completa de modelos ocultos. Fuera de la plantilla de
 * formularios: la llama cada switch, y la última lista en llegar gana.
 */
export async function updateHiddenModels(
  hidden: string[]
): Promise<ActionResult> {
  const result = await api
    .patch<ActionResult>("/profile/hidden-models", { hidden })
    .catch(apiError)
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
