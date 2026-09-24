import "server-only"
import { createClient } from "@/libs/supabase/server"
import type { PromptSkill } from "./skill-prompt"

/** Las skills de una respuesta: las disponibles y la pedida con "/". */
export interface ChatSkills {
  available: PromptSkill[]
  forced: PromptSkill | null
}

const COLUMNS = "id, name, description, instructions, command"

/**
 * Carga las skills de una respuesta: las activas de la persona, las del
 * proyecto (aunque estén apagadas en general) y la del comando "/", si la
 * pidió (`skillId`).
 */
export async function loadChatSkills(
  projectId: string | null,
  skillId: string | null
): Promise<ChatSkills> {
  const supabase = await createClient()

  const [{ data: enabled }, { data: links }, { data: forced }] =
    await Promise.all([
      supabase.from("skills").select(COLUMNS).eq("enabled", true),
      projectId
        ? supabase
            .from("project_skills")
            .select(`skills(${COLUMNS})`)
            .eq("project_id", projectId)
        : Promise.resolve({ data: [] }),
      skillId
        ? supabase
            .from("skills")
            .select(COLUMNS)
            .eq("id", skillId)
            .maybeSingle()
        : Promise.resolve({ data: null })
    ])

  const fromProject = (links ?? []).flatMap((link) =>
    link.skills ? [link.skills] : []
  )
  const byId = new Map(
    [...(enabled ?? []), ...fromProject].map((skill) => [skill.id, skill])
  )

  return { available: [...byId.values()], forced: forced ?? null }
}
