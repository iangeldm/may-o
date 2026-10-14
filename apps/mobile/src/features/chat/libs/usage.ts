// Copiado de may-o/src/features/chat/libs/usage.ts (scripts/sync-shared.mjs). No editar aquí.
import type { LanguageModelUsage } from "ai"
import type { ChatMessage } from "../types"

interface ChatUsage {
  /** Tokens de la última respuesta (el contexto que ocupa la charla). */
  used: number
  lastUsage: LanguageModelUsage | undefined
  /** De 0 a 1: cuánto del contexto del modelo está ocupado. */
  percent: number
  input: number
  output: number
  reasoning: number
  totalTokens: number
  /** Costo de todas las respuestas, en dólares. */
  cost: number
  /** Algún modelo no informó su precio. */
  hasUnknownCost: boolean
}

export function summarizeUsage(
  messages: ChatMessage[],
  maxTokens: number
): ChatUsage {
  const answers = messages.filter((item) => item.role === "assistant")
  const last = answers.at(-1)?.metadata?.usage

  let totalTokens = 0
  let cost = 0
  let hasUnknownCost = false
  for (const answer of answers) {
    totalTokens += answer.metadata?.usage?.totalTokens ?? 0
    cost += answer.metadata?.cost ?? 0
    if (answer.metadata?.cost === null) hasUnknownCost = true
    // Las respuestas que se regeneraron también se pagaron.
    for (const version of answer.metadata?.versions ?? []) {
      cost += version.cost ?? 0
      if (version.cost === null) hasUnknownCost = true
    }
  }

  const used = last?.totalTokens ?? 0
  return {
    used,
    lastUsage: last,
    percent: maxTokens > 0 ? Math.min(used / maxTokens, 1) : 0,
    input: last?.inputTokens ?? 0,
    output: last?.outputTokens ?? 0,
    reasoning: last?.outputTokenDetails?.reasoningTokens ?? 0,
    totalTokens,
    cost,
    hasUnknownCost
  }
}
