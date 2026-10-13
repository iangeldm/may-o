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
 * El modelo carga una skill completa cuando le sirve (el prompt solo lista
 * nombre y descripción) y lee sus archivos de apoyo de a uno. May-O
 * Server tiene una copia (src/libs/skills/skill-tools.ts).
 */
export function skillTools(
  available: PromptSkill[],
  forced: PromptSkill | null = null
): ToolSet {
  const all = forced
    ? [...available.filter((skill) => skill.name !== forced.name), forced]
    : available
  if (all.length === 0) return {}
  const find = (name: string) =>
    all.find((item) => item.name.toLowerCase() === name.trim().toLowerCase())
  const withFiles = all.filter((skill) => (skill.files?.length ?? 0) > 0)

  return {
    load_skill: tool({
      description:
        "Carga una de tus skills: sus instrucciones completas y la lista de sus archivos de apoyo. Úsala antes de responder si una skill sirve para lo que pide la persona, y síguela paso a paso.",
      inputSchema: z.object({
        name: z
          .string()
          .describe(
            `Nombre exacto de la skill: ${all.map((skill) => `"${skill.name}"`).join(", ")}`
          )
      }),
      execute: async ({ name }) => {
        const skill = find(name)
        if (!skill) return { error: `No hay una skill llamada "${name}".` }
        const files = skill.files ?? []
        return {
          name: skill.name,
          instructions: skill.instructions,
          ...(files.length > 0 && {
            archivos: files.map((file) => file.path),
            nota: "Lee con read_skill_file solo los archivos que el procedimiento pida, en el momento en que los pida."
          })
        }
      }
    }),
    ...(withFiles.length > 0 && {
      read_skill_file: tool({
        description:
          "Lee un archivo de apoyo (guía, plantilla o ejemplo) de una skill que load_skill listó. Léelo cuando las instrucciones de la skill lo indiquen, no todos de una vez.",
        inputSchema: z.object({
          skill: z.string().describe("Nombre de la skill"),
          path: z
            .string()
            .describe('Ruta del archivo, p. ej. "references/checklist.md"')
        }),
        execute: async ({ skill: name, path }) => {
          const skill = find(name)
          if (!skill) return { error: `No hay una skill llamada "${name}".` }
          const wanted = path.trim().replace(/^\.\//, "")
          const file = skill.files?.find((item) => item.path === wanted)
          if (!file) {
            const paths = (skill.files ?? []).map((item) => item.path)
            return {
              error: paths.length
                ? `«${skill.name}» no tiene «${path}». Sus archivos: ${paths.join(", ")}`
                : `«${skill.name}» no tiene archivos de apoyo.`
            }
          }
          return { path: file.path, content: file.content }
        }
      })
    })
  }
}
