import { SITE } from "@/config/site"
import type { ChatMessage } from "@/features/chat"

/*
 * «Mayo · voz» guarda todo lo que le pides, pero el modelo solo ve lo
 * reciente: lo de la sesión actual (sin pausas largas) y como mucho
 * `historyMessages` mensajes, empezando siempre por una pregunta tuya.
 */
export function voiceHistory(
  messages: ChatMessage[],
  {
    idleMs = SITE.assistant.sessionIdleMs,
    max = SITE.assistant.historyMessages
  }: { idleMs?: number; max?: number } = {}
): ChatMessage[] {
  let start = Math.max(0, messages.length - max)
  // La sesión empieza tras la última pausa larga.
  for (let index = messages.length - 1; index > start; index -= 1) {
    const current = time(messages[index])
    const previous = time(messages[index - 1])
    if (current && previous && current - previous > idleMs) {
      start = index
      break
    }
  }
  const recent = messages.slice(start)
  const firstQuestion = recent.findIndex((message) => message.role === "user")
  return firstQuestion > 0 ? recent.slice(firstQuestion) : recent
}

function time(message: ChatMessage | undefined) {
  const at = message?.metadata?.createdAt
  return at ? Date.parse(at) : 0
}
