import type { ModelMessage, SystemModelMessage } from "ai"

/*
 * Caché del prompt para Claude (Anthropic directo o por OpenRouter). Claude
 * no cachea solo: hay que marcar hasta 4 puntos (`cache_control`) y cobra la
 * lectura a 0,1× y la escritura a 1,25×. En un turno de 40 pasos casi todo
 * el prompt se repite en cada paso, así que esto baja el costo de entrada
 * ~80–90%. Los demás proveedores (OpenAI, Gemini, DeepSeek) cachean el
 * prefijo solos: para ellos basta con no cambiarlo (prompt congelado,
 * recordatorios al final).
 *
 * Marcas (3 de 4): el system prompt (cubre también las herramientas, que van
 * antes) y los dos últimos mensajes de la historia (sin los recordatorios):
 * cada paso lee lo que escribió el anterior y deja su propia marca.
 */

const EPHEMERAL = { type: "ephemeral" } as const
const MARK = "mayo"

/** ¿Este modelo ("proveedor:modelo") necesita las marcas de caché? */
export function usesPromptCache(modelId: string): boolean {
  const [provider = "", ...rest] = modelId.toLowerCase().split(":")
  const model = rest.join(":")
  if (provider === "anthropic") return true
  return provider === "openrouter" && /^anthropic\/|claude/.test(model)
}

/** El system prompt como mensaje con su marca (o tal cual si no hace falta). */
export function cachedInstructions(
  system: string,
  modelId: string
): string | SystemModelMessage {
  if (!usesPromptCache(modelId)) return system
  return {
    role: "system",
    content: system,
    providerOptions: { anthropic: { cacheControl: EPHEMERAL } }
  }
}

/**
 * Mueve las marcas a los últimos `count` mensajes que no son recordatorios
 * (los del paso anterior se quitan: Anthropic acepta 4 como mucho).
 */
export function withCacheMarks(
  messages: ModelMessage[],
  isReminder: (message: ModelMessage) => boolean,
  count = 2
): ModelMessage[] {
  const marked = new Set<number>()
  for (let i = messages.length - 1; i >= 0 && marked.size < count; i--) {
    if (!isReminder(messages[i]) && messages[i].role !== "system") marked.add(i)
  }
  return messages.map((message, index) =>
    marked.has(index) ? mark(message) : unmark(message)
  )
}

function mark(message: ModelMessage): ModelMessage {
  const options = message.providerOptions ?? {}
  return {
    ...message,
    providerOptions: {
      ...options,
      anthropic: { ...options.anthropic, cacheControl: EPHEMERAL },
      [MARK]: { ...options[MARK], cache: true }
    }
  } as ModelMessage
}

function unmark(message: ModelMessage): ModelMessage {
  const options = message.providerOptions
  const own = options?.[MARK] as { cache?: boolean } | undefined
  if (!own?.cache) return message
  const anthropic = { ...(options?.anthropic as Record<string, unknown>) }
  delete anthropic.cacheControl
  const rest: Record<string, unknown> = { ...own }
  delete rest.cache
  return {
    ...message,
    providerOptions: { ...options, anthropic, [MARK]: rest }
  } as ModelMessage
}
