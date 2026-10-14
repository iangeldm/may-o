import { waitUntil } from "@vercel/functions"
import { type LanguageModel, generateText } from "ai"
import { SITE } from "@/config/site"

// Cuántos mensajes recientes se leen para actualizar una memoria.
const RECENT_MESSAGES = 12

// De qué es la memoria: cambia de quién se habla y qué se guarda.
const SUBJECTS = {
  project: {
    who: "un proyecto",
    keep: "Guarda solo lo que sirve en otras conversaciones del proyecto: hechos, decisiones, datos, preferencias y tareas pendientes."
  },
  person: {
    who: "la persona con la que hablas",
    keep: "Guarda solo lo que sirve en cualquier conversación futura: quién es, sus gustos y preferencias, su trabajo, sus proyectos y metas. Nunca guardes contraseñas, claves, datos de pago ni temas de salud."
  }
} as const

export type MemorySubject = keyof typeof SUBJECTS

/** Un mensaje reducido a quién habló y qué dijo. */
export interface TranscriptLine {
  role: "user" | "assistant"
  text: string
}

export function buildMemoryPrompt(
  subject: MemorySubject,
  memory: string,
  transcript: TranscriptLine[],
  maxChars: number
): string {
  const { who, keep } = SUBJECTS[subject]
  const conversation = transcript
    .slice(-RECENT_MESSAGES)
    .map(
      (line) =>
        `${line.role === "user" ? "Persona" : "Asistente"}: ${line.text}`
    )
    .join("\n\n")

  return `Eres la memoria de ${who}. Actualiza la memoria con lo nuevo de la conversación.

Reglas:
- ${keep}
- No guardes saludos, relleno ni cosas de una sola vez.
- Si algo nuevo contradice la memoria, deja lo nuevo.
- Escribe en español, en viñetas cortas de Markdown agrupadas por tema (### Tema).
- Máximo ${maxChars} caracteres. Si no cabe, resume lo más viejo.
- Responde SOLO con la memoria actualizada, sin explicaciones.

<memoria_actual>
${memory || "(vacía)"}
</memoria_actual>

<conversacion>
${conversation}
</conversacion>`
}

/**
 * Tras la primera respuesta y luego cada `memoryEveryTurns`, para no gastar el
 * cupo gratis.
 */
export function isMemoryTurn(answers: number): boolean {
  return answers > 0 && (answers - 1) % SITE.ai.memoryEveryTurns === 0
}

/**
 * Deja `rewrite` para después de responder. `finish(null)` si no toca o
 * falló; se cancela con `signal`. En Vercel la función se congela al
 * responder: `waitUntil` la mantiene viva hasta que termine (fuera de Vercel
 * no hace nada y el proceso sigue vivo solo; en Next era `after`).
 */
export function scheduleAfterAnswer(
  signal: AbortSignal,
  rewrite: (transcript: TranscriptLine[]) => Promise<void>
) {
  let finish: (transcript: TranscriptLine[] | null) => void = () => {}
  const transcript = new Promise<TranscriptLine[] | null>((resolve) => {
    finish = resolve
  })
  signal.addEventListener("abort", () => finish(null))

  waitUntil(
    transcript
      .then((lines) => (lines ? rewrite(lines) : undefined))
      // Una memoria que falla no puede tumbar el servidor: se intenta en otro turno.
      .catch(() => undefined)
  )

  return { finish }
}

/** La memoria nueva, o `null` si el modelo falla (p. ej. sin cupo) o no escribe nada. */
export async function rewriteMemory(
  model: LanguageModel,
  subject: MemorySubject,
  memory: string,
  transcript: TranscriptLine[],
  maxChars: number
): Promise<string | null> {
  try {
    const { text } = await generateText({
      model,
      prompt: buildMemoryPrompt(subject, memory, transcript, maxChars),
      maxRetries: 0
    })
    return text.trim().slice(0, maxChars) || null
  } catch {
    // Sin memoria nueva esta vez; se intenta de nuevo más adelante.
    return null
  }
}
