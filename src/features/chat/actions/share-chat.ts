"use server"

import { NO_SESSION, getSession } from "@/libs/supabase/session"

/**
 * Crea el enlace público de una conversación (o devuelve el que ya tiene).
 * Devuelve `shareId` además del error: quien llama arma el enlace con él.
 */
export async function shareChat(
  chatId: string
): Promise<{ error?: string; shareId?: string }> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { data: chat } = await supabase
    .from("chats")
    .select("share_id")
    .eq("id", chatId)
    .eq("user_id", user.id)
    .maybeSingle()
  if (!chat) return { error: "Esta conversación aún no está guardada." }
  if (chat.share_id) return { shareId: chat.share_id }

  const shareId = crypto.randomUUID()
  const { error } = await supabase
    .from("chats")
    .update({ share_id: shareId })
    .eq("id", chatId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos crear el enlace." }

  return { shareId }
}
