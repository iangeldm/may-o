"use server"

import { getSession } from "@/libs/supabase/session"
import type { Skill } from "../types"

/** Tus skills, sin sus instrucciones (las lee el servidor al responder). */
export async function getSkills(): Promise<Skill[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("skills")
    .select("id, name, description, command, plugin_id")
    .eq("user_id", user.id)
    .order("name")

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    command: row.command,
    pluginId: row.plugin_id
  }))
}
