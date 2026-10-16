"use server"

import { api, apiError } from "@/libs/api/server"
import type { HubCandidateRow } from "../types"

/** Qué skills hay en un repo de GitHub o una URL. */
export async function browseHubSkills(
  source: string
): Promise<{ found?: HubCandidateRow[]; error?: string }> {
  return api
    .post<{ found?: HubCandidateRow[]; error?: string }>("/skills/hub/browse", {
      source
    })
    .catch(apiError)
}
