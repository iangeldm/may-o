"use server"

import { api } from "@/libs/api/server"
import type { Project } from "../types"

/** Un proyecto del usuario, o `null` si no existe o es de otra persona. */
export async function getProject(id: string): Promise<Project | null> {
  return api.get<Project | null>(`/projects/${id}`).catch(() => null)
}
