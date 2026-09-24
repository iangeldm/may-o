"use server"

import { getSession } from "@/libs/supabase/session"
import type { Skill } from "../types"

/** Las skills del usuario, por nombre. */
export async function getSkills(): Promise<Skill[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("skills")
    .select("id, name, description, instructions, command, enabled, plugin_id")
    .eq("user_id", user.id)
    .order("name")

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    instructions: row.instructions,
    command: row.command,
    enabled: row.enabled,
    pluginId: row.plugin_id,
    fromPlugin: row.plugin_id !== null
  }))
}
