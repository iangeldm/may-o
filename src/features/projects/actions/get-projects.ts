"use server"

import { getSession } from "@/libs/supabase/session"
import type { ProjectSummary } from "../types"

/** Los proyectos del usuario, del más reciente al más viejo, con sus cuentas. */
export async function getProjects(): Promise<ProjectSummary[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("projects")
    .select(
      "id, name, description, updated_at, chats(count), project_files(count)"
    )
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    chatCount: row.chats[0]?.count ?? 0,
    fileCount: row.project_files[0]?.count ?? 0,
    updatedAt: row.updated_at
  }))
}
