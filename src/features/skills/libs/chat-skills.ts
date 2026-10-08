import { type ToolSet, tool } from "ai"
import "server-only"
import { z } from "zod"
import { api } from "@/libs/api/server"
import type { PromptSkill } from "./skill-prompt"

/** Las skills de una respuesta: las disponibles y la pedida con "/". */
interface ChatSkills {
  available: PromptSkill[]
  forced: PromptSkill | null
}

/** Las activas y la del "/" (`skillId`), con sus instrucciones (May-O Server). */
export async function loadChatSkills(
  skillId: string | null
): Promise<ChatSkills> {
  const query: Record<string, string> = skillId ? { skillId } : {}
  return api
    .get<ChatSkills>("/skills/chat", { query })
    .catch(() => ({ available: [], forced: null }))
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
