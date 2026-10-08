"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Activa o apaga una conexión (apagada, sus herramientas no se ofrecen). */
export async function toggleConnection(
  connectionId: string,
  enabled: boolean
): Promise<ActionResult> {
  const result = await api
    .patch<ActionResult>(`/connections/${connectionId}/enabled`, {
      enabled
    })
    .catch(apiError)
  revalidatePath(SITE.routes.extensions, "layout")
  return result
}
