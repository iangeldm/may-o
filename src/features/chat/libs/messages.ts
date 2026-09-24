import { isToolUIPart } from "ai"
import { SITE } from "@/config/site"
import { messageText } from "@/libs/ai/messages"
import type { ChatMessage } from "../types"

/** Título de un chat: el inicio del primer mensaje. */
export function buildTitle(message: ChatMessage | undefined): string {
  return (
    messageText(message).trim().slice(0, SITE.limits.chat.titleLength) ||
    "Nueva conversación"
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
