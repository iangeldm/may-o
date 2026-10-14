"use server"

import { api } from "@/libs/api/server"
import type { ProjectSummary } from "../types"

/** Los proyectos del usuario, del más reciente al más viejo, con sus cuentas. */
export async function getProjects(): Promise<ProjectSummary[]> {
  return api.get<ProjectSummary[]>("/projects").catch(() => [])
}
