"use client"

import { useEffect, useState } from "react"
import { createChatTransport } from "../libs/chat-transport"

/**
 * Un transporte por conversación que siempre manda el `body` actual
 * (modelo, esfuerzo, proyecto…), también en el reenvío automático tras
 * aprobar una herramienta.
 */
export function useChatTransport(body: Record<string, unknown>) {
  const [chat] = useState(createChatTransport)

  useEffect(() => {
    chat.setBody(body)
  })

  return chat.transport
}
