"use server"

import { getSession } from "@/libs/supabase/session"
import type { ToolPermission } from "../types"

/** Las herramientas que la persona permitió "siempre", las más nuevas arriba. */
export async function getToolPermissions(): Promise<ToolPermission[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("tool_permissions")
    .select("tool, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })

  return (data ?? []).map((row) => ({
    tool: row.tool,
    createdAt: row.created_at
  }))
}
