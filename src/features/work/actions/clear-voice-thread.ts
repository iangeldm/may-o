"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION } from "@/libs/supabase/session"
import { deleteThread } from "../libs/local-store"
import { workUser } from "../libs/work-user"
import { VOICE_THREAD_ID } from "../types"

/**
 * Borra «Mayo · voz»: sus mensajes y sus copias para deshacer (Pulso se
 * queda). El asistente olvida lo hablado aparte (`resetAssistant`).
 */
export async function clearVoiceThread(): Promise<{ error?: string }> {
  const userId = await workUser()
  if (!userId) return { error: NO_SESSION }
  await deleteThread(userId, VOICE_THREAD_ID)
  revalidatePath(`${SITE.routes.work}/${VOICE_THREAD_ID}`)
  return {}
}
