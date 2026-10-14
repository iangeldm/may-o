"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Los locales piden su dirección y la clave es opcional. */
export async function saveProviderKey(
  providerId: string,
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const result = await api
    .put<ActionResult>(
      `/provider-keys/${providerId}`,
      Object.fromEntries(formData)
    )
    .catch(apiError)
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
