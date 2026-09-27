import { type ToolSet, tool } from "ai"
import "server-only"
import { z } from "zod"
import { createClient } from "@/libs/supabase/server"
import type { PromptSkill } from "./skill-prompt"

/** Las skills de una respuesta: las disponibles y la pedida con "/". */
export interface ChatSkills {
  available: PromptSkill[]
  forced: PromptSkill | null
}

const COLUMNS = "id, name, description, instructions, command"

/**
 * Las activas, las del proyecto (aunque estén apagadas) y la del "/"
 * (`skillId`).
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

/**
 * El modelo carga una skill completa cuando le sirve; el prompt solo lista
 * nombre y descripción.
 */
export function skillTools(available: PromptSkill[]): ToolSet {
  if (available.length === 0) return {}

  return {
    load_skill: tool({
      description:
        "Carga las instrucciones completas de una de tus skills por su nombre. Úsala antes de responder si una skill sirve para lo que pide la persona.",
      inputSchema: z.object({
        name: z
          .string()
          .describe(
            `Nombre exacto de la skill: ${available.map((skill) => `"${skill.name}"`).join(", ")}`
          )
      }),
      execute: async ({ name }) => {
        const skill = available.find(
          (item) => item.name.toLowerCase() === name.trim().toLowerCase()
        )
        if (!skill) return { error: `No hay una skill llamada "${name}".` }
        return { name: skill.name, instructions: skill.instructions }
      }
    })
  }
}
