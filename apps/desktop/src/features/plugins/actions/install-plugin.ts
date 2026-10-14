"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/**
 * Instala o actualiza (quita la versión anterior). `secrets`: la clave de cada
 * servidor MCP, por nombre.
 */
export async function installPlugin(
  pluginId: string,
  secrets: Record<string, string>
): Promise<ActionResult> {
  const result = await api
    .post<ActionResult>(`/plugins/${pluginId}/install`, { secrets })
    .catch(apiError)
  revalidatePath(SITE.routes.extensions, "layout")
  return result
}
