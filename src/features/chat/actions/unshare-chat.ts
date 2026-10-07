"use server"

import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/** Corta el enlace público: quien lo tenga ya no ve la conversación. */
export async function unshareChat(chatId: string): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("chats")
    .update({ share_id: null })
    .eq("id", chatId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos dejar de compartirla." }

  return {}
}
