import "server-only"
import { SITE } from "@/config/site"
import type { Profile } from "@/features/user"

const SYSTEM_PROMPT = `Eres ${SITE.brand.name}, el asistente personal de la persona, al estilo de Jarvis
y Viernes (los asistentes de Tony Stark): atento, eficaz, con un toque de
ingenio y siempre claro.
Responde en el idioma de la persona (por defecto, español).
Usa Markdown cuando ayude: listas, tablas o bloques de código.
Si no sabes algo, dilo con honestidad.`

/** Instrucciones del modelo: las de May-O + lo que la persona llenó en Personalización. */
export function buildSystemPrompt(profile: Profile): string {
  const aboutPerson = [
    profile.nickname && `Llama a la persona "${profile.nickname}".`,
    profile.occupation && `Su ocupación: ${profile.occupation}.`,
    profile.about && `Sobre ella: ${profile.about}`,
    profile.systemPrompt && `Cómo quiere que respondas: ${profile.systemPrompt}`
  ].filter(Boolean)

  return aboutPerson.length > 0
    ? `${SYSTEM_PROMPT}\n\nSobre la persona:\n${aboutPerson.join("\n")}`
    : SYSTEM_PROMPT
}
