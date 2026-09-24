"use server"

import { getSession } from "@/libs/supabase/session"
import type { ChatProject } from "../types"

/** Los proyectos a donde se puede mover una conversación (nombre e id). */
export async function getProjectOptions(): Promise<ChatProject[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("projects")
    .select("id, name")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })

  return data ?? []
}
