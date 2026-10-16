"use server"

import { api, apiError } from "@/libs/api/server"
import type { HubReview } from "../types"

/**
 * Baja y revisa una skill sin instalarla. Para actualizar una instalada,
 * `source` es su `ref`.
 */
export async function reviewHubSkill(
  source: string
): Promise<{ review?: HubReview; error?: string }> {
  return api
    .post<{ review?: HubReview; error?: string }>("/skills/hub/review", {
      source
    })
    .catch(apiError)
}
