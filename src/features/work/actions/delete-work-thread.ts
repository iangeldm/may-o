"use server"

import { NO_SESSION } from "@/libs/supabase/session"
import { deleteThread, isValidId } from "../libs/local-store"
import { workUser } from "../libs/work-user"

/** Borra la conversación, sus mensajes y sus copias para deshacer. */
export async function deleteWorkThread(
  id: string
): Promise<{ error?: string }> {
  if (!isValidId(id)) return { error: "Conversación no válida." }
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  await deleteThread(userId, id)
  return {}
}
