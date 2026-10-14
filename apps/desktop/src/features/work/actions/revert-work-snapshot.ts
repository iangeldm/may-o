"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION } from "@/libs/session"
import { revertSnapshot } from "../libs/activity"
import { workUser } from "../libs/work-user"

/** Vuelve el proyecto a como estaba antes de ese turno (se puede regresar). */
export async function revertWorkSnapshot(
  eventId: number
): Promise<{ files?: string[]; error?: string }> {
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  const result = await revertSnapshot(userId, eventId).catch(
    (error: Error) => ({
      error: error.message
    })
  )
  revalidatePath(SITE.routes.activity)
  return result
}
