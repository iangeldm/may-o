"use server"

import path from "node:path"
import { previewUndo } from "@/agent/snapshot/checkpoints"
import { isValidId, userDir } from "../libs/local-store"
import { workUser } from "../libs/work-user"
import type { UndoPreview } from "../types"

/** Lo que haría "Deshacer" en esta conversación (`null`: nada que deshacer). */
export async function getUndoPreview(
  threadId: string
): Promise<UndoPreview | null> {
  const userId = await workUser()
  if (!userId || !isValidId(threadId)) return null
  return previewUndo(path.join(userDir(userId), "checkpoints", threadId))
}
