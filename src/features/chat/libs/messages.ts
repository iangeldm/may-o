import { SITE } from "@/config/site"
import type { ChatMessage } from "../types"

/** El texto de un mensaje (sin archivos ni razonamiento). */
export function messageText(message: ChatMessage | undefined): string {
  return (message?.parts ?? [])
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("")
}

/** Título de un chat: el inicio del primer mensaje. */
export function buildTitle(message: ChatMessage | undefined): string {
  return (
    messageText(message).trim().slice(0, SITE.limits.chat.titleLength) ||
    "Nueva conversación"
  )
}

/** ¿La respuesta ya tiene texto, razonamiento o fuentes? */
export function hasContent(message: ChatMessage): boolean {
  return message.parts.some(
    (part) =>
      (part.type === "text" && part.text.trim() !== "") ||
      (part.type === "reasoning" && part.text.trim() !== "") ||
      part.type === "source-url"
  )
}
