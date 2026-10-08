import { type ToolSet, tool } from "ai"
import { z } from "zod"
import type { PromptSkill } from "./skill-prompt"

/**
 * El modelo carga una skill completa cuando le sirve; el prompt solo lista
 * nombre y descripción. Copia de `skillTools` en
 * may-o-desktop/src/features/skills/libs/chat-skills.ts.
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
