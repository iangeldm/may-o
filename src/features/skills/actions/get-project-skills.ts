"use server"

import { getSession } from "@/libs/supabase/session"

/** Los ids de las skills elegidas para un proyecto. */
export async function getProjectSkills(projectId: string): Promise<string[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("project_skills")
    .select("skill_id")
    .eq("project_id", projectId)
    .eq("user_id", user.id)

  return (data ?? []).map((row) => row.skill_id)
}
