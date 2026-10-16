"use server"

import { NO_SESSION } from "@/libs/session"
import { removeInstalled } from "../libs/hub-skills"
import { workUser } from "../libs/work-user"

/** Quita una skill del hub (queda archivada en skills/.archive, no se borra). */
export async function removeHubSkill(
  name: string
): Promise<{ name?: string; error?: string }> {
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  try {
    return { name: removeInstalled(userId, name) }
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "No pude quitarla."
    }
  }
}
