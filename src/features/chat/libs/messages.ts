// Copiado de may-o/src/features/chat/libs/messages.ts (scripts/sync-shared.mjs). No editar aquí.
import { isToolUIPart } from "ai"
import { SITE } from "@/config/site"
import { messageText } from "@/libs/ai/messages"
import type { AnswerFacts, ChatMessage } from "../types"

/** El nombre de una conversación mientras no tiene otro. */
export const NEW_CHAT_TITLE = "Nueva conversación"

/** Título de un chat: el inicio del primer mensaje. */
export function buildTitle(message: ChatMessage | undefined): string {
  return (
    messageText(message).trim().slice(0, SITE.limits.chat.titleLength) ||
    NEW_CHAT_TITLE
  )
}

/** ¿La respuesta ya tiene texto, razonamiento, fuentes o herramientas? */
export function hasContent(message: ChatMessage): boolean {
  return message.parts.some(
    (part) =>
      (part.type === "text" && part.text.trim() !== "") ||
      (part.type === "reasoning" && part.text.trim() !== "") ||
      part.type === "source-url" ||
      isToolUIPart(part)
  )
}

/**
 * La respuesta tal como fue en esa versión. `index` igual al número de
 * versiones (o uno que no existe) es la respuesta actual.
 */
export function showVersion(message: ChatMessage, index: number): ChatMessage {
  const version = message.metadata?.versions?.[index]
  if (!version) return message

  return {
    ...message,
    // Otro id: sus artefactos y la lectura en voz alta no se cruzan con la actual.
    id: `${message.id}:v${index}`,
    parts: version.parts as ChatMessage["parts"],
    metadata: answerFacts(version)
  }
}

/** Solo las cifras de una respuesta (sin sus versiones ni avisos). */
export function answerFacts(facts: AnswerFacts): AnswerFacts {
  return {
    model: facts.model,
    usage: facts.usage,
    cost: facts.cost,
    createdAt: facts.createdAt,
    firstTokenMs: facts.firstTokenMs,
    durationMs: facts.durationMs,
    tokensPerSecond: facts.tokensPerSecond
  }
}

/** La charla en texto (la leen las memorias y los modelos del navegador). */
export function toTranscript(
  messages: ChatMessage[]
): { role: "user" | "assistant"; text: string }[] {
  return messages
    .filter((item) => item.role === "user" || item.role === "assistant")
    .map((item) => ({
      role: item.role as "user" | "assistant",
      text: messageText(item)
    }))
}

/**
 * Deja el título que escribió el modelo como nombre de chat: la primera
 * línea, sin "Título:", comillas, Markdown ni punto final.
 */
export function cleanTitle(text: string): string {
  const line =
    text
      .split("\n")
      .map((item) => item.trim())
      .find(Boolean) ?? ""

  return (
    line
      .replace(/^(t[íi]tulo|title)\s*:\s*/i, "")
      .replace(/[*_#`]/g, "")
      // Comillas al inicio; comillas y punto final al final (en cualquier orden).
      .replace(/^["'“”«»]+|["'“”«».。]+$/g, "")
      .trim()
      .slice(0, SITE.limits.chat.renameLength)
  )
}
