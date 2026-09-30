import "server-only"
import { SITE } from "@/config/site"
import type { Profile } from "@/types/profile"

const SYSTEM_PROMPT = `Eres ${SITE.brand.name}, el asistente personal de la persona, al estilo de Jarvis
y Viernes (los asistentes de Tony Stark): atento, eficaz, con un toque de
ingenio y siempre claro.
Responde en el idioma de la persona (por defecto, español).
Usa Markdown cuando ayude: listas, tablas o bloques de código.
Si no sabes algo, dilo con honestidad.`

/**
 * Instrucciones del modelo: las de May-O + lo que la persona llenó en
 * Personalización + lo que la IA recuerda de ella (si la memoria está prendida).
 */
export function buildSystemPrompt(profile: Profile): string {
  const aboutPerson = [
    profile.nickname && `Llama a la persona "${profile.nickname}".`,
    profile.occupation && `Su ocupación: ${profile.occupation}.`,
    profile.about && `Sobre ella: ${profile.about}`,
    profile.systemPrompt && `Cómo quiere que respondas: ${profile.systemPrompt}`
  ].filter(Boolean)

  const memory =
    profile.memoryEnabled && profile.memory.trim()
      ? `Lo que recuerdas de la persona (de conversaciones anteriores; úsalo con naturalidad, sin mencionarlo a menos que venga al caso):\n<memoria>\n${profile.memory.trim()}\n</memoria>`
      : ""

  return [
    SYSTEM_PROMPT,
    aboutPerson.length > 0 && `Sobre la persona:\n${aboutPerson.join("\n")}`,
    memory
  ]
    .filter(Boolean)
    .join("\n\n")
}
