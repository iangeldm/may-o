"use server"

import { z } from "zod"
import { SITE } from "@/config/site"
import { NO_SESSION } from "@/libs/supabase/session"
import { updateProject } from "../libs/local-store"
import { workUser } from "../libs/work-user"

const name = z.string().trim().min(1).max(SITE.ai.work.projectNameLength)

export async function renameWorkProject(
  id: string,
  value: string
): Promise<{ error?: string }> {
  const parsed = name.safeParse(value)
  if (!parsed.success) return { error: "Escribe un nombre." }
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  const done = await updateProject(userId, id, { name: parsed.data })
  return done ? {} : { error: "No encontramos ese proyecto." }
}
