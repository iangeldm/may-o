"use server"

import { api } from "@/libs/api/server"
import type { WorkShareLink } from "../types"

/** El enlace de una conversación de Work, o `null` si no se comparte. */
export async function getWorkShare(
  threadId: string
): Promise<WorkShareLink | null> {
  return api
    .get<{ shareId: string | null; updatedAt?: string }>(
      `/work-shares/${encodeURIComponent(threadId)}`
    )
    .then((result) =>
      result.shareId
        ? { shareId: result.shareId, updatedAt: result.updatedAt ?? "" }
        : null
    )
    .catch(() => null)
}
