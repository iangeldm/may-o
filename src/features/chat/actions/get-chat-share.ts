"use server"

import { getSession } from "@/libs/supabase/session"

/** El id del enlace público de una conversación, o `null` si no se comparte. */
export async function getChatShare(chatId: string): Promise<string | null> {
  const { supabase, user } = await getSession()
  if (!user) return null

  const { data } = await supabase
    .from("chats")
    .select("share_id")
    .eq("id", chatId)
    .eq("user_id", user.id)
    .maybeSingle()

  return data?.share_id ?? null
}
