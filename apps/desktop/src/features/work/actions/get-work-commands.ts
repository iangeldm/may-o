"use server"

import { listCustomCommands } from "@may-o/agent"
import { workStore } from "../libs/local-store"
import { workUser } from "../libs/work-user"
import { placeFolder } from "../libs/worktrees"
import type { WorkPlace } from "../types"

/**
 * Los comandos propios para el menú «/» de Work: los personales
 * (<datos>/commands/) y los del proyecto (.mayo/commands/, del worktree si la
 * conversación tiene uno).
 */
export async function getWorkCommands(
  place: WorkPlace | null
): Promise<{ command: string; description: string }[]> {
  const userId = await workUser()
  if (!userId) return []
  const folder = place
    ? await placeFolder(userId, place.projectId, place.threadId)
    : null
  return listCustomCommands(workStore(userId).dataDir, folder).map((item) => ({
    command: item.name,
    description: item.argumentHint
      ? `${item.description} · ${item.argumentHint}`
      : item.description
  }))
}
