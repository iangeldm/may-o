"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Desde ahora se usa sin pedir permiso. Se quita en Conectores → Permisos. */
export async function allowTool(tool: string): Promise<ActionResult> {
  const result = await api
    .post<ActionResult>("/tool-permissions", { tool })
    .catch(apiError)
  revalidatePath(SITE.routes.extensions, "layout")
  return result
}
