import "server-only"
import type { ProjectChunk } from "../types"

interface ProjectPromptInput {
  name: string
  description: string
  instructions: string
  memory: string
  fileNames: string[]
  chatTitles: string[]
  chunks: ProjectChunk[]
}

/**
 * El proyecto en el system prompt: instrucciones, memoria, documentos y trozos
 * citados como "[archivo · parte n]".
 */
export function buildProjectPrompt({
  name,
  description,
  instructions,
  memory,
  fileNames,
  chatTitles,
  chunks
}: ProjectPromptInput): string {
  const sections = [
    `Esta conversación es parte del proyecto "${name}".${description ? ` ${description}` : ""}`,
    instructions && `Instrucciones del proyecto (síguelas):\n${instructions}`,
    memory &&
      `Lo que recuerdas de otras conversaciones de este proyecto:\n${memory}`,
    chatTitles.length > 0 &&
      `Otras conversaciones del proyecto: ${chatTitles.map((title) => `"${title}"`).join(", ")}.`,
    fileNames.length > 0 && `Documentos del proyecto: ${fileNames.join(", ")}.`,
    chunks.length > 0 &&
      [
        "Fragmentos de los documentos relacionados con el último mensaje. Úsalos si sirven y cítalos así: [archivo · parte n]. Si no alcanzan para responder, dilo.",
        ...chunks.map(
          (chunk) =>
            `<fragmento cita="[${chunk.fileName} · parte ${chunk.position + 1}]">\n${chunk.content}\n</fragmento>`
        )
      ].join("\n\n")
  ]

  return sections.filter(Boolean).join("\n\n")
}
