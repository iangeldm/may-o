"use server"

import type { ChatProject } from "@/features/shell"
import { getSession } from "@/libs/supabase/session"

/** Nombre e id de cada proyecto, del más reciente al más viejo (sidebar y "Mover a proyecto"). */
export async function getProjectList(): Promise<ChatProject[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("projects")
    .select("id, name")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })

  return data ?? []
}
