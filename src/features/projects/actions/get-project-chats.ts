"use server"

import { api } from "@/libs/api/server"
import type { ProjectChat } from "../types"

/** Las conversaciones de un proyecto, la más reciente primero. */
export async function getProjectChats(
  projectId: string
): Promise<ProjectChat[]> {
  return api.get<ProjectChat[]>(`/projects/${projectId}/chats`).catch(() => [])
}
