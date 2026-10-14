"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { OAUTH_RETURN, api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/**
 * Con OAuth devuelve `redirect` (la página del servicio); sin clave conecta en
 * el acto. Reutiliza la conexión si ya existe.
 */
export async function connectCatalog(catalogId: string): Promise<ActionResult> {
  const result = await api
    .post<ActionResult>(`/connections/catalog/${catalogId}`, {}, OAUTH_RETURN)
    .catch(apiError)
  revalidatePath(SITE.routes.extensions, "layout")
  return result
}
