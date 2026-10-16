"use server"

import { NO_SESSION } from "@/libs/session"
import { reviewHubSkill as review } from "../libs/hub-skills"
import { workUser } from "../libs/work-user"
import type { HubReview } from "../types"

/**
 * Baja y revisa una skill sin instalarla. Con `update`, `source` es el nombre
 * de una instalada y se vuelve a bajar de su misma fuente.
 */
export async function reviewHubSkill(
  source: string,
  update = false
): Promise<{ review?: HubReview; error?: string }> {
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  if (!source.trim() || source.length > 500) {
    return { error: "Escribe dueño/repo/ruta o una URL." }
  }
  return review(userId, source, update)
    .then((result) => ({ review: result }))
    .catch((error: unknown) => ({
      error: error instanceof Error ? error.message : "No pude revisarla."
    }))
}
