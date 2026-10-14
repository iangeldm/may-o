import { api, apiError } from "@/libs/api"
import type { ActionResult } from "@/types/action-result"
import type { Skill } from "../types"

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
