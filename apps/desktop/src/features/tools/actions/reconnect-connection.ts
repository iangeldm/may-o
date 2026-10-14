"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { OAUTH_RETURN, api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/**
 * Vuelve a iniciar sesión en una conexión OAuth. Devuelve `redirect` con la
 * página del servicio.
 */
export async function reconnectConnection(
  connectionId: string
): Promise<ActionResult> {
  const result = await api
    .post<ActionResult>(
      `/connections/${connectionId}/reconnect`,
      {},
      OAUTH_RETURN
    )
    .catch(apiError)
  revalidatePath(SITE.routes.extensions, "layout")
  return result
}
