import "server-only"

/** Un archivo de apoyo de una skill ("references/checklist.md"). */
export interface SkillFile {
  path: string
  content: string
}

export interface PromptSkill {
  name: string
  description: string
  instructions: string
  command: string | null
  /** Guías, plantillas y ejemplos que se leen con `read_skill_file`. */
  files?: SkillFile[]
}

/**
 * Lista las disponibles (se cargan con `load_skill`) y pone completa la del
 * "/comando". May-O Server tiene una copia (src/libs/skills/skill-prompt.ts).
 */
export function buildSkillsPrompt(
  available: PromptSkill[],
  forced: PromptSkill | null,
  canLoad: boolean
): string {
  const sections: string[] = []

  if (forced) {
    const files = forced.files ?? []
    const guides =
      canLoad && files.length > 0
        ? `\nSus archivos de apoyo (léelos con read_skill_file cuando el proceso lo pida): ${files.map((file) => file.path).join(", ")}`
        : ""
    sections.push(
      `La persona pidió la skill "${forced.name}"${forced.command ? ` (/${forced.command})` : ""}. Síguela paso a paso en esta respuesta:\n<skill nombre="${forced.name}">\n${forced.instructions}\n</skill>${guides}`
    )
  }

  const others = available.filter((skill) => skill.name !== forced?.name)
  if (canLoad && others.length > 0) {
    sections.push(
      [
        "Tienes estas skills (procedimientos guardados por la persona). Si una sirve para lo que pide, cárgala con load_skill antes de responder y síguela; sus guías se leen con read_skill_file solo cuando el proceso lo pida:",
        ...others.map((skill) => {
          const count = skill.files?.length ?? 0
          return `- ${skill.name}${skill.description ? `: ${skill.description}` : ""}${count ? ` (+${count} guías)` : ""}`
        })
      ].join("\n")
    )
  }

  return sections.join("\n\n")
}
