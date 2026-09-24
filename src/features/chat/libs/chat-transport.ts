import { DefaultChatTransport } from "ai"
import { SITE } from "@/config/site"
import type { ChatMessage } from "../types"

/**
 * El transporte del chat. Solo manda el último mensaje (el historial lo
 * tiene el servidor) y siempre lleva el `body` guardado con `setBody`
 * (modelo, esfuerzo, proyecto…): así también el reenvío automático tras
 * aprobar una herramienta, que el SDK hace sin pasar por `sendMessage`.
 */
export function createChatTransport() {
  let body: Record<string, unknown> = {}

  const transport = new DefaultChatTransport<ChatMessage>({
    api: SITE.routes.api.chat,
    body: () => body,
    prepareSendMessagesRequest: ({ id, messages, trigger, body }) => ({
      body: { id, message: messages.at(-1), trigger, ...body }
    })
  })

  return {
    transport,
    setBody: (next: Record<string, unknown>) => {
      body = next
    }
  }
}
