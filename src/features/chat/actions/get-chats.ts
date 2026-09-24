"use server"

import { SITE } from "@/config/site"
import { getSession } from "@/libs/supabase/session"
import type { ChatSummary } from "../types"

/** Las conversaciones del usuario, de la más reciente a la más vieja. */
export async function getChats(): Promise<ChatSummary[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("chats")
    .select("id, title, project:projects(id, name)")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })
    .limit(SITE.limits.chat.sidebarChats)

  return data ?? []
}
