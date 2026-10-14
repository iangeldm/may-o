"use server"

import { api } from "@/libs/api/server"

/** Los ids de las skills que usa un proyecto. */
export async function getProjectSkills(projectId: string): Promise<string[]> {
  return api.get<string[]>(`/projects/${projectId}/skills`).catch(() => [])
}
