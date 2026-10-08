"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Quita la clave de un proveedor (`providerId` llega con `.bind`). */
export async function removeProviderKey(
  providerId: string
): Promise<ActionResult> {
  const result = await api
    .delete<ActionResult>(`/provider-keys/${providerId}`)
    .catch(apiError)
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
