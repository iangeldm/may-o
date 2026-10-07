"use server"

import { getSession } from "@/libs/supabase/session"
import type { SkillCommand } from "../types"

/** Los comandos "/" de las skills activas, para el menú del cuadro de texto. */
export async function getSkillCommands(): Promise<SkillCommand[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("skills")
    .select("id, command, name, description")
    .eq("user_id", user.id)
    .eq("enabled", true)
    .not("command", "is", null)
    .order("command")

  return (data ?? []).map((row) => ({
    id: row.id,
    command: row.command ?? "",
    name: row.name,
    description: row.description
  }))
}
