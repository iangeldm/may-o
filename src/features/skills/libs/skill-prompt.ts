import "server-only"

/** Lo que el prompt necesita de una skill. */
export interface PromptSkill {
  name: string
  description: string
  instructions: string
  command: string | null
}

/**
 * La parte del system prompt sobre skills.
 * - Las disponibles se listan con nombre y descripción; el modelo carga las
 *   instrucciones completas con la herramienta `load_skill` cuando le sirven
 *   (solo si el modelo usa herramientas: `canLoad`).
 * - La elegida con "/comando" va completa: hay que seguirla en este turno.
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
