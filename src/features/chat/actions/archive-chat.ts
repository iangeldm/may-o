"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/** Saca una conversación del sidebar sin borrarla (o la devuelve con `false`). */
export async function archiveChat(
  chatId: string,
  archived: boolean
): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  // Al archivarla deja de estar fijada: si vuelve, vuelve como una más.
  const { error } = await supabase
    .from("chats")
    .update(
      archived
        ? { archived_at: new Date().toISOString(), pinned_at: null }
        : { archived_at: null }
    )
    .eq("id", chatId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos archivar la conversación." }

  revalidatePath(SITE.routes.chat, "layout")
  return {}
}
