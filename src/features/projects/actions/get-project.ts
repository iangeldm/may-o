"use server"

import { getSession } from "@/libs/supabase/session"
import type { Project } from "../types"

/** Un proyecto del usuario, o `null` si no existe o es de otra persona. */
export async function getProject(id: string): Promise<Project | null> {
  const { supabase, user } = await getSession()
  if (!user) return null

  const { data } = await supabase
    .from("projects")
    .select(
      "id, name, description, instructions, memory, memory_updated_at, updated_at"
    )
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle()
  if (!data) return null

  return {
    id: data.id,
    name: data.name,
    description: data.description,
    instructions: data.instructions,
    memory: data.memory,
    memoryUpdatedAt: data.memory_updated_at,
    updatedAt: data.updated_at
  }
}
