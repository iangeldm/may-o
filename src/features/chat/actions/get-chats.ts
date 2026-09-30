"use server"

import { SITE } from "@/config/site"
import type { ChatSummary } from "@/features/shell"
import { getSession } from "@/libs/supabase/session"

/** Las conversaciones del sidebar: primero las fijadas, sin las archivadas. */
export async function getChats(): Promise<ChatSummary[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("chats")
    .select("id, title, pinned_at, project:projects(id, name)")
    .eq("user_id", user.id)
    .is("archived_at", null)
    .order("pinned_at", { ascending: false, nullsFirst: false })
    .order("updated_at", { ascending: false })
    .limit(SITE.limits.chat.sidebarChats)

  return (data ?? []).map(({ pinned_at, ...chat }) => ({
    ...chat,
    pinned: pinned_at !== null
  }))
}
