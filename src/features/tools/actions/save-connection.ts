"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { OAUTH_RETURN, api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/**
 * Crea (`null`) o edita una conexión y la prueba. Al editar, una clave vacía
 * conserva la guardada.
 */
export async function saveConnection(
  connectionId: string | null,
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const result = await api
    .post<ActionResult>(
      "/connections",
      { id: connectionId, ...Object.fromEntries(formData) },
      OAUTH_RETURN
    )
    .catch(apiError)
  revalidatePath(SITE.routes.extensions, "layout")
  return result
}
