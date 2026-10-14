"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Tu nombre (se ve en el menú y la IA lo usa si no elegiste apodo). */
export async function updateName(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const result = await api
    .patch<ActionResult>("/profile/name", Object.fromEntries(formData))
    .catch(apiError)
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
