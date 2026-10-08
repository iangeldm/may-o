"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Guarda la memoria (editada a mano), la prende o apaga, o la borra (`intent=clear`). */
export async function updateMemory(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const result = await api
    .patch<ActionResult>("/profile/memory", Object.fromEntries(formData))
    .catch(apiError)
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
