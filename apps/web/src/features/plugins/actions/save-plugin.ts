"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/**
 * Guarda una extensión propia como privada y la reinstala en la cuenta del
 * autor. Una clave vacía conserva la guardada.
 */
export async function savePlugin(
  pluginId: string | null,
  text: string,
  secrets: Record<string, string>
): Promise<ActionResult & { slug?: string }> {
  const result = await api
    .post<ActionResult & { slug?: string }>("/plugins", {
      id: pluginId,
      text,
      secrets
    })
    .catch(apiError)
  revalidatePath(SITE.routes.extensions, "layout")
  return result
}
