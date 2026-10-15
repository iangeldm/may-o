"use server"

import { isValidId } from "../libs/local-store"
import { workUser } from "../libs/work-user"
import { readWorktree } from "../libs/worktrees"
import type { WorkWorktree, WorktreeChanges } from "../types"

/** El worktree de la conversación y lo que traería (`null`: no tiene). */
export async function getWorkWorktree(
  threadId: string
): Promise<{ worktree: WorkWorktree; changes: WorktreeChanges } | null> {
  if (!isValidId(threadId)) return null
  const userId = await workUser()
  if (!userId) return null
  return readWorktree(userId, threadId)
}
