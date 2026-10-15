"use server"

import { api } from "@/libs/api/server"
import type { HubSkillRow } from "../types"

/** Las skills que instalaste desde el Skills Hub. */
export async function getHubSkills(): Promise<HubSkillRow[]> {
  return api.get<HubSkillRow[]>("/skills/hub").catch(() => [])
}
