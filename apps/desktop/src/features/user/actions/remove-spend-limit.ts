"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Quita un límite de gasto ("all" o el id de un proveedor). */
export async function removeSpendLimit(scope: string): Promise<ActionResult> {
  const result = await api
    .delete<ActionResult>(`/spend-limits/${scope}`)
    .catch(apiError)
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
