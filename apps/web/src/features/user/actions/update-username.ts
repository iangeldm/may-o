"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Se guarda sin @ y en minúsculas. */
export async function updateUsername(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const result = await api
    .patch<ActionResult>("/profile/username", Object.fromEntries(formData))
    .catch(apiError)
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
