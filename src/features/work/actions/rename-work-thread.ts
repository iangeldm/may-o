"use server"

import { z } from "zod"
import { SITE } from "@/config/site"
import { NO_SESSION } from "@/libs/supabase/session"
import { updateThread } from "../libs/local-store"
import { workUser } from "../libs/work-user"

const title = z.string().trim().min(1).max(SITE.limits.chat.renameLength)

export async function renameWorkThread(
  id: string,
  value: string
): Promise<{ error?: string }> {
  const parsed = title.safeParse(value)
  if (!parsed.success) return { error: "Escribe un nombre." }
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  const done = await updateThread(userId, id, { title: parsed.data })
  return done ? {} : { error: "No encontramos esa conversación." }
}
