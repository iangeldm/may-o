"use server"

import { getSession } from "@/libs/supabase/session"
import type { ChatSummary } from "../types"

/** Una conversación del usuario, o `null` si no existe o es de otra persona. */
export async function getChat(id: string): Promise<ChatSummary | null> {
  const { supabase, user } = await getSession()
  if (!user) return null

  const { data } = await supabase
    .from("chats")
    .select("id, title, project:projects(id, name)")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle()

  return data
}
