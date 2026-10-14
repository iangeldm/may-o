"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Vuelve a probar una conexión y actualiza sus herramientas. */
export async function testConnection(
  connectionId: string
): Promise<ActionResult> {
  const result = await api
    .post<ActionResult>(`/connections/${connectionId}/test`)
    .catch(apiError)
  revalidatePath(SITE.routes.extensions, "layout")
  return result
}
