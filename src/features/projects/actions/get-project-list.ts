"use server"

import { getSession } from "@/libs/supabase/session"
import type { ProjectRef } from "../types"

/** Nombre e id de cada proyecto, del más reciente al más viejo (para el sidebar). */
export async function getProjectList(): Promise<ProjectRef[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("projects")
    .select("id, name")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })

  return data ?? []
}
