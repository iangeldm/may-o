"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/** Fija una conversación arriba del sidebar (o la suelta con `false`). */
export async function pinChat(
  chatId: string,
  pinned: boolean
): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("chats")
    .update({ pinned_at: pinned ? new Date().toISOString() : null })
    .eq("id", chatId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos fijar la conversación." }

  revalidatePath(SITE.routes.chat, "layout")
  return {}
}
