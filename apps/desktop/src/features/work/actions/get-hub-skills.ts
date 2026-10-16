"use server"

import { listHubSkills } from "../libs/hub-skills"
import { workUser } from "../libs/work-user"
import type { HubSkillRow } from "../types"

/** Las skills del Skills Hub en este equipo (`null`: fuera del escritorio o sin sesión). */
export async function getHubSkills(): Promise<HubSkillRow[] | null> {
  const userId = await workUser()
  if (!userId) return null
  return listHubSkills(userId)
}
