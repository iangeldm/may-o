"use server"

import { NO_SESSION } from "@/libs/supabase/session"
import { updateThread } from "../libs/local-store"
import { workUser } from "../libs/work-user"

export async function pinWorkThread(
  id: string,
  pinned: boolean
): Promise<{ error?: string }> {
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  const done = await updateThread(userId, id, { pinned: Boolean(pinned) })
  return done ? {} : { error: "No encontramos esa conversación." }
}
