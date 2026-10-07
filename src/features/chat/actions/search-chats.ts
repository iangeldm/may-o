"use server"

import { SITE } from "@/config/site"
import { getSession } from "@/libs/supabase/session"
import type { ChatSearchResult } from "../types"

/** Busca en el título y en el texto de los mensajes (también en las archivadas). */
export async function searchChats(query: string): Promise<ChatSearchResult[]> {
  const text = query.trim().slice(0, SITE.limits.chat.searchLength)
  if (!text) return []

  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase.rpc("search_chats", {
    p_query: text,
    p_count: SITE.limits.chat.searchResults
  })

  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    projectName: row.project_name,
    snippet: row.snippet,
    archived: row.archived
  }))
}
