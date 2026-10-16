"use server"

import { NO_SESSION } from "@/libs/session"
import { browseHubSkills as browse } from "../libs/hub-skills"
import { workUser } from "../libs/work-user"
import type { HubCandidateRow } from "../types"

/** Qué skills hay en un repo de GitHub o una URL. */
export async function browseHubSkills(
  source: string
): Promise<{ found?: HubCandidateRow[]; error?: string }> {
  if (!(await workUser())) return { error: NO_SESSION }
  if (!source.trim() || source.length > 500) {
    return { error: "Escribe dueño/repo o una URL de GitHub." }
  }
  return browse(source)
    .then((found) => ({ found }))
    .catch((error: unknown) => ({ error: messageOf(error) }))
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : "No pude leer esa fuente."
}
