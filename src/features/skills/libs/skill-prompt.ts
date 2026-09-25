import "server-only"

export interface PromptSkill {
  name: string
  description: string
  instructions: string
  command: string | null
}

/**
 * Lista las disponibles (se cargan con `load_skill`) y pone completa la del
 * "/comando".
 */
export function buildSkillsPrompt(
  available: PromptSkill[],
  forced: PromptSkill | null,
  canLoad: boolean
): string {
  const sections: string[] = []

  if (forced) {
    sections.push(
      `La persona pidió la skill "${forced.name}"${forced.command ? ` (/${forced.command})` : ""}. Síguela en esta respuesta:\n<skill nombre="${forced.name}">\n${forced.instructions}\n</skill>`
    )
  }

  const others = available.filter((skill) => skill.name !== forced?.name)
  if (canLoad && others.length > 0) {
    sections.push(
      [
        "Tienes estas skills (instrucciones guardadas por la persona). Si una sirve para lo que pide, cárgala con la herramienta load_skill antes de responder:",
        ...others.map(
          (skill) =>
            `- ${skill.name}${skill.description ? `: ${skill.description}` : ""}`
        )
      ].join("\n")
    )
  }

  return sections.join("\n\n")
}
