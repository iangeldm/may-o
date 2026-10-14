"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"
import type { ApprovalMode } from "../types"

/** Cuándo pide permiso una conexión: siempre, solo si cambia algo o nunca. */
export async function setConnectionApproval(
  connectionId: string,
  approval: ApprovalMode
): Promise<ActionResult> {
  const result = await api
    .patch<ActionResult>(`/connections/${connectionId}/approval`, {
      approval
    })
    .catch(apiError)
  revalidatePath(SITE.routes.extensions, "layout")
  return result
}
