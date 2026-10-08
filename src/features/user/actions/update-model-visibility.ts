"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Muestra u oculta los modelos de pago de OpenRouter (el checkbox solo llega si está marcado). */
export async function updateModelVisibility(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const result = await api
    .patch<ActionResult>(
      "/profile/model-visibility",
      Object.fromEntries(formData)
    )
    .catch(apiError)
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
