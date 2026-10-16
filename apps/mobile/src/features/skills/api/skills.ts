import { api, apiError } from "@/libs/api"
import type { ActionResult } from "@/types/action-result"
import type { HubCandidateRow, HubReview, HubSkillRow, Skill } from "../types"

/* Las skills: las mismas rutas de May-O Server que usan la web y el escritorio. */

/** Tus skills, sin sus instrucciones (las lee el servidor al responder). */
export async function getSkills(): Promise<Skill[]> {
  return api.get<Skill[]>("/skills").catch(() => [])
}

export async function getProjectSkills(projectId: string): Promise<string[]> {
  return api.get<string[]>(`/projects/${projectId}/skills`).catch(() => [])
}

/** Las skills que usa un proyecto: reemplaza la lista entera por `skillIds`. */
export async function setProjectSkills(
  projectId: string,
  skillIds: string[]
): Promise<ActionResult> {
  return api
    .put<ActionResult>(`/projects/${projectId}/skills`, { skillIds })
    .catch(apiError)
}

/* Skills Hub: skills de GitHub o de una URL que May-O Server revisa y guarda. */

/** Las skills que instalaste desde el Skills Hub. */
export async function getHubSkills(): Promise<HubSkillRow[]> {
  return api.get<HubSkillRow[]>("/skills/hub").catch(() => [])
}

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

/**
 * Instala lo que se revisó: el servidor vuelve a bajar ese commit y no lo
 * instala si cambió (`accept`: la persona aceptó una con «precaución»).
 */
export async function installHubSkill(
  review: HubReview,
  accept: boolean
): Promise<ActionResult> {
  return api
    .post<ActionResult>("/skills/hub/install", {
      source: review.source,
      commit: review.commit,
      digest: review.digest,
      accept
    })
    .catch(apiError)
}

/** Quita de tu cuenta una skill del Skills Hub. */
export async function removeHubSkill(id: string): Promise<ActionResult> {
  return api.delete<ActionResult>(`/skills/hub/${id}`).catch(apiError)
}
