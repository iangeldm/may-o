"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Crea o cambia un límite de gasto mensual: el total o el de un proveedor. */
export async function saveSpendLimit(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const result = await api
    .put<ActionResult>("/spend-limits", Object.fromEntries(formData))
    .catch(apiError)
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
