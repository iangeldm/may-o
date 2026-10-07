import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"
import type { Skill } from "../types"

/*
 * Las acciones de skills de la web (may-o/src/features/skills/actions):
 * get-skills, get-project-skills y set-project-skills.
 */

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
  return {}
}
