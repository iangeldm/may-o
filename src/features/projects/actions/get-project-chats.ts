"use server"

import { getSession } from "@/libs/supabase/session"
import type { ProjectChat } from "../types"

/** Las conversaciones de un proyecto, de la más reciente a la más vieja. */
export async function getProjectChats(
  projectId: string
): Promise<ProjectChat[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("chats")
    .select("id, title, updated_at")
    .eq("project_id", projectId)
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })

  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    updatedAt: row.updated_at
  }))
}
