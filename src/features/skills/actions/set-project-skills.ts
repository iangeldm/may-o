"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/** Las skills que usa un proyecto: reemplaza la lista entera por `skillIds`. */
export async function setProjectSkills(
  projectId: string,
  skillIds: string[]
): Promise<ActionResult> {
  const valid =
    Array.isArray(skillIds) &&
    skillIds.every((id) => typeof id === "string" && id.length <= 64)
  if (!valid) return { error: "La lista de skills no es válida." }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error: deleteError } = await supabase
    .from("project_skills")
    .delete()
    .eq("project_id", projectId)
    .eq("user_id", user.id)
  if (deleteError) return { error: SAVE_ERROR }

  if (skillIds.length > 0) {
    const { error } = await supabase.from("project_skills").insert(
      skillIds.map((skillId) => ({
        project_id: projectId,
        skill_id: skillId
      }))
    )
    if (error) return { error: SAVE_ERROR }
  }

  revalidatePath(SITE.routes.projects, "layout")
  return {}
}
