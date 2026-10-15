"use server"

import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Borra la copia del servidor: quien tenga el enlace ya no la ve. */
export async function unshareWorkThread(
  threadId: string
): Promise<ActionResult> {
  return api
    .delete<ActionResult>(`/work-shares/${encodeURIComponent(threadId)}`)
    .catch(apiError)
}
