"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/**
 * Solo admins. Decide sobre la versión que vio (`reviewedAt`): si el autor la
 * cambió, se revisa de nuevo.
 */
export async function reviewPlugin(
  pluginId: string,
  reviewedAt: string,
  decision: "published" | "rejected",
  note: string
): Promise<ActionResult> {
  const result = await api
    .post<ActionResult>(`/plugins/${pluginId}/review`, {
      reviewedAt,
      decision,
      note
    })
    .catch(apiError)
  revalidatePath(SITE.routes.extensions, "layout")
  return result
}
