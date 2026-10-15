"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"
import type { HubReview } from "../types"

/**
 * Instala lo que se revisó: el servidor vuelve a bajar ese commit y no lo
 * instala si cambió (`accept`: la persona aceptó una con «precaución»).
 */
export async function installHubSkill(
  review: HubReview,
  accept: boolean
): Promise<ActionResult> {
  const result = await api
    .post<ActionResult>("/skills/hub/install", {
      source: review.source,
      commit: review.commit,
      digest: review.digest,
      accept
    })
    .catch(apiError)
  revalidatePath(SITE.routes.extensions, "layout")
  return result
}
