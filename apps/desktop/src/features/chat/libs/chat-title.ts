import "server-only"

// Lo que se lee de la charla para ponerle nombre.
const MAX_CHARS = 2000

/** Pide un nombre corto para la conversación, a partir de la pregunta y la respuesta. */
export function buildTitlePrompt(question: string, answer: string): string {
  return `Ponle un título a esta conversación.

Reglas:
- De 2 a 6 palabras, en el idioma de la persona.
- Que diga de qué trata, no que copie la pregunta. Ej: una petición larga para crear una landing page → "Detalles para landing page".
- Sin comillas, sin punto final y sin emojis.
- Responde SOLO con el título.

<pregunta>
${question.slice(0, MAX_CHARS)}
</pregunta>

<respuesta>
${answer.slice(0, MAX_CHARS)}
</respuesta>`
}
