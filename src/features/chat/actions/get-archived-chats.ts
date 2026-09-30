"use server"

import { getSession } from "@/libs/supabase/session"
import type { ArchivedChat } from "../types"

/** Las conversaciones archivadas, la última archivada primero. */
export async function getArchivedChats(): Promise<ArchivedChat[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("chats")
    .select("id, title, archived_at")
    .eq("user_id", user.id)
    .not("archived_at", "is", null)
    .order("archived_at", { ascending: false })

  return (data ?? []).map((chat) => ({
    id: chat.id,
    title: chat.title,
    archivedAt: chat.archived_at ?? ""
  }))
}
