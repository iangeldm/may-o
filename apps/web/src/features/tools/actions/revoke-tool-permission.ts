"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Quita un permiso "siempre": la herramienta vuelve a pedir permiso. */
export async function revokeToolPermission(
  tool: string
): Promise<ActionResult> {
  const result = await api
    .delete<ActionResult>(`/tool-permissions/${encodeURIComponent(tool)}`)
    .catch(apiError)
  revalidatePath(SITE.routes.extensions, "layout")
  return result
}
