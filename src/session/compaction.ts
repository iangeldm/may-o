// Plantilla de opencode (core/src/session/compaction.ts) y traspaso de
// hermes-agent (agent/context_compressor.py), ambos MIT.
import type { LanguageModelV4 } from "@ai-sdk/provider"
import { type ModelMessage, generateText } from "ai"
import { getContextWindow } from "tokenlens"
import { AGENT_CONFIG } from "../config"
import { redact } from "../permissions/redact"
import compactionPrompt from "../prompt/text/compaction.md"
import handoff from "../prompt/text/handoff.md"
import type { TodoItem } from "../protocol"
import { type AgentStore, type StoredMessage, messageText } from "./store"

/*
 * Contexto largo, en tres pasos:
 *
 *   1. Podar sin modelo: las salidas de herramientas viejas (más allá de los
 *      últimos ~40 000 tokens) pasan a "[Salida antigua borrada…]". Muchas
 *      veces basta. Nunca se podan las de load_skill.
 *   2. Resumir con plantilla fija (Objetivo / Hecho / En curso / …) con el
 *      modelo auxiliar, de forma incremental (recibe el resumen anterior).
 *   3. Texto de traspaso + la lista de tareas y las skills que se habían
 *      cargado (para volver a cargarlas).
 *
 * Se compacta al pasar del 75% en ventanas pequeñas y del 50% en las grandes,
 * cuando el proveedor dice "contexto excedido" o cuando la persona lo pide.
 */

const LIMITS = AGENT_CONFIG.compaction
const PRUNED = "[Salida antigua borrada para ahorrar espacio]"

/** Tokens que se pueden usar de la ventana del modelo. */
export function usableTokens(modelId: string, known?: number): number {
  const info = getContextWindow(modelId) as
    | {
        combinedMax?: number
        totalMax?: number
        inputMax?: number
        outputMax?: number
      }
    | undefined
  const window =
    known ??
    info?.inputMax ??
    info?.combinedMax ??
    info?.totalMax ??
    LIMITS.defaultWindow
  const reserve = Math.min(
    LIMITS.outputReserve,
    info?.outputMax ?? LIMITS.outputReserve
  )
  return Math.max(8000, window - reserve)
}

/** El umbral a partir del que se compacta. */
export function compactAt(usable: number) {
  return Math.floor(
    usable *
      (usable <= LIMITS.smallWindow ? LIMITS.smallRatio : LIMITS.largeRatio)
  )
}

/** Estimación barata: ~4 caracteres por token. */
export function estimateTokens(value: unknown): number {
  try {
    return Math.ceil(JSON.stringify(value).length / 4)
  } catch {
    return 0
  }
}

// --- 1. Podar ------------------------------------------------------------------

/**
 * Las salidas de herramientas más viejas que los últimos `keep` tokens se
 * reemplazan por un aviso corto (en los mensajes del modelo).
 */
export function pruneToolOutputs(
  messages: ModelMessage[],
  keep: number = LIMITS.keepToolTokens
): ModelMessage[] {
  let recent = 0
  const result = [...messages]
  for (let i = result.length - 1; i >= 0; i--) {
    const message = result[i]
    if (message.role !== "tool") {
      recent += estimateTokens(message.content)
      continue
    }
    const size = estimateTokens(message.content)
    recent += size
    if (recent <= keep) continue
    result[i] = {
      ...message,
      content: message.content.map((part) =>
        part.type === "tool-result" && part.toolName !== "load_skill"
          ? { ...part, output: { type: "text" as const, value: PRUNED } }
          : part
      )
    }
  }
  return result
}

// --- 2 y 3. Resumir y traspasar -------------------------------------------------

export interface PreparedHistory<T extends StoredMessage> {
  /** Lo que el modelo ve después del resumen. */
  messages: T[]
  /** El texto que va antes (resumen + traspaso), si hay compactación. */
  preface: string | null
  /** ¿Se compactó en esta llamada? */
  compacted: boolean
  summary: string | null
}

/**
 * La historia de un turno: aplica la última compactación y, si todavía no
 * cabe (o `force`), resume lo más viejo con el modelo auxiliar.
 */
export async function prepareHistory<T extends StoredMessage>({
  store,
  threadId,
  messages,
  modelId,
  contextWindow,
  auxModel,
  force = false,
  keepMessages,
  abortSignal
}: {
  store: AgentStore
  threadId: string
  messages: T[]
  modelId: string
  contextWindow?: number
  auxModel: () => LanguageModelV4
  force?: boolean
  /** Como mucho estos mensajes recientes sin resumir (la voz: solo la sesión). */
  keepMessages?: number
  abortSignal?: AbortSignal
}): Promise<PreparedHistory<T>> {
  const last = store.compactions(threadId).at(-1)
  const cut = last ? messages.findIndex((m) => m.id === last.uptoMessageId) : -1
  let visible = cut >= 0 ? messages.slice(cut + 1) : messages
  let summary = cut >= 0 ? (last?.summary ?? null) : null

  const usable = usableTokens(modelId, contextWindow)
  const size = estimateTokens(visible) + estimateTokens(summary)
  let compacted = false

  const tooMany = keepMessages !== undefined && visible.length > keepMessages
  if ((force || tooMany || size > compactAt(usable)) && visible.length > 2) {
    // Se quedan los mensajes más recientes hasta ~30% de lo usable (y la última pregunta).
    const budget = Math.floor(usable * 0.3)
    // Con tope de mensajes se deja la mitad: así no se resume en cada turno.
    const floor = tooMany
      ? visible.length - Math.max(2, Math.floor((keepMessages ?? 0) / 2))
      : 0
    let keepFrom = visible.length
    let kept = 0
    while (keepFrom > floor) {
      const next = estimateTokens(visible[keepFrom - 1])
      if (kept + next > budget && keepFrom < visible.length - 1) break
      kept += next
      keepFrom -= 1
    }
    // Empezar en una pregunta de la persona (no a mitad de una respuesta).
    while (keepFrom < visible.length && visible[keepFrom].role !== "user") {
      keepFrom += 1
    }
    const lastUser = visible.findLastIndex((m) => m.role === "user")
    keepFrom = Math.min(keepFrom, lastUser >= 0 ? lastUser : visible.length - 1)
    if (force && keepFrom === 0) keepFrom = Math.max(0, lastUser)

    const old = visible.slice(0, keepFrom)
    if (old.length > 0) {
      summary = await summarize(old, summary, auxModel(), abortSignal)
      store.saveCompaction(threadId, old[old.length - 1].id, summary)
      visible = visible.slice(keepFrom)
      compacted = true
    }
  }

  return {
    messages: visible,
    preface: summary
      ? preface(
          summary,
          store.todos<TodoItem>(threadId),
          messages.slice(0, messages.length - visible.length)
        )
      : null,
    compacted,
    summary
  }
}

async function summarize(
  messages: StoredMessage[],
  previous: string | null,
  model: LanguageModelV4,
  abortSignal?: AbortSignal
): Promise<string> {
  const transcript = messages
    .map(
      (message) =>
        `${message.role === "user" ? "Persona" : "Agente"}: ${transcriptOf(message)}`
    )
    .join("\n\n")
    .slice(-120_000)
  const { text } = await generateText({
    model,
    system: compactionPrompt,
    prompt: `${previous ? `<resumen_previo>\n${previous}\n</resumen_previo>\n\n` : ""}<conversacion>\n${transcript}\n</conversacion>`,
    abortSignal,
    maxRetries: 2
  })
  return redact(text.trim())
}

/** Texto y, de cada herramienta, su nombre y un trozo de lo que devolvió. */
function transcriptOf(message: StoredMessage): string {
  const text = messageText(message)
  const tools = message.parts
    .map(
      (part) =>
        part as {
          type?: string
          input?: unknown
          output?: unknown
          state?: string
        }
    )
    .filter(
      (part) => part.type?.startsWith("tool-") || part.type === "dynamic-tool"
    )
    .map((part) => {
      const name = part.type?.replace(/^tool-/, "") ?? "herramienta"
      const input = JSON.stringify(part.input ?? {}).slice(0, 300)
      const output = JSON.stringify(part.output ?? part.state ?? "").slice(
        0,
        600
      )
      return `[${name} ${input} → ${output}]`
    })
  return [text, ...tools].filter(Boolean).join("\n")
}

/** Resumen + traspaso + tareas abiertas + skills que hay que volver a cargar. */
function preface(
  summary: string,
  todos: TodoItem[],
  summarized: StoredMessage[]
): string {
  const open = todos.filter((item) => item.status !== "done")
  const skills = new Set<string>()
  for (const message of summarized) {
    for (const part of message.parts as {
      type?: string
      input?: { name?: string }
    }[]) {
      if (part.type === "tool-load_skill" && part.input?.name)
        skills.add(part.input.name)
    }
  }
  return [
    `<resumen_previo>\n${summary}\n</resumen_previo>`,
    handoff.trim(),
    open.length > 0 &&
      `Tu lista de tareas sigue así:\n${open.map((item) => `- [${item.status === "in_progress" ? "en curso" : "pendiente"}] ${item.text}`).join("\n")}`,
    skills.size > 0 &&
      `[SKILL_PODADA: ${[...skills].join(", ")}] Si la sigues necesitando, vuelve a cargarla con load_skill (y sus guías con read_skill_file).`
  ]
    .filter(Boolean)
    .join("\n\n")
}
