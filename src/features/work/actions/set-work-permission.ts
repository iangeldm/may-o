"use server"

import type { PermissionMode } from "@/features/chat"
import { NO_SESSION } from "@/libs/session"
import { updateThread } from "../libs/local-store"
import { workUser } from "../libs/work-user"

/** Manual, Auto o Plan. Si la conversación aún no existe, viaja con el primer mensaje. */
export async function setWorkPermission(
  id: string,
  mode: PermissionMode
): Promise<{ error?: string }> {
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  await updateThread(userId, id, {
    permissionMode: mode === "auto" || mode === "plan" ? mode : "manual"
  })
  return {}
}
