import { after } from "next/server"
import { type LanguageModel, generateText } from "ai"
import "server-only"
import { SITE } from "@/config/site"
import { createClient } from "@/libs/supabase/server"

const { memoryChars } = SITE.limits.projects

// Cuántos mensajes recientes se leen para actualizar la memoria.
const RECENT_MESSAGES = 12

/** Un mensaje reducido a quién habló y qué dijo. */
export interface TranscriptLine {
  role: "user" | "assistant"
  text: string
}

export function buildMemoryPrompt(
  memory: string,
  transcript: TranscriptLine[]
): string {
  const conversation = transcript
    .slice(-RECENT_MESSAGES)
    .map(
      (line) =>
        `${line.role === "user" ? "Persona" : "Asistente"}: ${line.text}`
    )
    .join("\n\n")

  return `Eres la memoria de un proyecto. Actualiza la memoria con lo nuevo de la conversación.

Reglas:
- Guarda solo lo que sirve en otras conversaciones del proyecto: hechos, decisiones, datos, preferencias y tareas pendientes.
- No guardes saludos, relleno ni cosas de una sola vez.
- Si algo nuevo contradice la memoria, deja lo nuevo.
- Escribe en español, en viñetas cortas de Markdown agrupadas por tema (### Tema).
- Máximo ${memoryChars} caracteres. Si no cabe, resume lo más viejo.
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
 * Actualiza la memoria después de responder (`after`). `finish(null)` si no
 * toca o falló; se cancela con `signal`.
 */
export function scheduleMemoryUpdate(
  projectId: string,
  model: LanguageModel,
  signal: AbortSignal
) {
  let finish: (transcript: TranscriptLine[] | null) => void = () => {}
  const transcript = new Promise<TranscriptLine[] | null>((resolve) => {
    finish = resolve
  })
  signal.addEventListener("abort", () => finish(null))

  after(async () => {
    const lines = await transcript
    if (lines) await rewriteProjectMemory(projectId, model, lines)
  })

  return { finish }
}

/** Si el modelo falla (p. ej. sin cupo), la memoria queda como estaba. */
async function rewriteProjectMemory(
  projectId: string,
  model: LanguageModel,
  transcript: TranscriptLine[]
): Promise<void> {
  const supabase = await createClient()
  const { data: project } = await supabase
    .from("projects")
    .select("memory")
    .eq("id", projectId)
    .maybeSingle()
  if (!project) return

  try {
    const { text } = await generateText({
      model,
      prompt: buildMemoryPrompt(project.memory, transcript),
      maxRetries: 0
    })
    const memory = text.trim().slice(0, memoryChars)
    if (!memory) return

    await supabase
      .from("projects")
      .update({ memory, memory_updated_at: new Date().toISOString() })
      .eq("id", projectId)
  } catch {
    // Sin memoria nueva esta vez; se intenta de nuevo más adelante.
  }
}
