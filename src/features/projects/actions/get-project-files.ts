"use server"

import { api } from "@/libs/api/server"
import type { ProjectFile } from "../types"

/** Los documentos de un proyecto, del más viejo al más nuevo. */
export async function getProjectFiles(
  projectId: string
): Promise<ProjectFile[]> {
  return api.get<ProjectFile[]>(`/projects/${projectId}/files`).catch(() => [])
}
