"use server"

import type { ChatProject } from "@/features/shell"
import { api } from "@/libs/api/server"

/** Nombre e id de cada proyecto, del más reciente al más viejo (sidebar y "Mover a proyecto"). */
export async function getProjectList(): Promise<ChatProject[]> {
  return api.get<ChatProject[]>("/projects/names").catch(() => [])
}
