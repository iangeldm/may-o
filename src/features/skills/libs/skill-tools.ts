import { type ToolSet, tool } from "ai"
import "server-only"
import { z } from "zod"
import type { PromptSkill } from "./skill-prompt"

/**
 * `load_skill`: el modelo carga las instrucciones completas de una skill
 * disponible cuando decide que le sirve (el prompt solo lista nombre y
 * descripción). Sin skills no hay herramienta.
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
