"use server"

import { NO_SESSION } from "@/libs/session"
import { installReviewed } from "../libs/hub-skills"
import { workUser } from "../libs/work-user"

/** Instala lo que se revisó (`accept`: la persona aceptó una con «precaución»). */
export async function installHubSkill(
  token: string,
  accept: boolean
): Promise<{ name?: string; error?: string }> {
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  try {
    return { name: installReviewed(userId, token, accept) }
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "No pude instalarla."
    }
  }
}
