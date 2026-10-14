"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Dónde vale el filtro de modelos: chat y proyectos, o también la batalla. */
export async function updateModelFilter(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const result = await api
    .patch<ActionResult>("/profile/model-filter", Object.fromEntries(formData))
    .catch(apiError)
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
