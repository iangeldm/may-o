"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION } from "@/libs/session"
import { unrevertSnapshot } from "../libs/activity"
import { workUser } from "../libs/work-user"

/** Regresa lo que se revirtió (como estaba justo antes de revertir). */
export async function unrevertWorkSnapshot(
  eventId: number
): Promise<{ files?: string[]; error?: string }> {
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  const result = await unrevertSnapshot(userId, eventId).catch(
    (error: Error) => ({ error: error.message })
  )
  revalidatePath(SITE.routes.activity)
  return result
}
