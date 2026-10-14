import { type UIMessage, isToolUIPart } from "ai"

/** El texto de un mensaje (sin archivos ni razonamiento). */
export function messageText(message: UIMessage | undefined): string {
  return (message?.parts ?? [])
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("")
}

// Los estados en que una herramienta ya tiene su resultado (o su "no").
const DONE = new Set(["output-available", "output-error", "output-denied"])

/**
 * Sin herramientas a medias: los proveedores rechazan una llamada sin
 * resultado ("Tool result is missing"). Pasa si se detuvo la respuesta, se
 * interrumpió por voz o se cerró la ventana mientras corría una acción. En el
 * último mensaje se deja el permiso que acabas de responder (la respuesta
 * sigue desde ahí); en los anteriores solo lo que terminó.
 */
export function withoutPendingTools<T extends UIMessage>(messages: T[]): T[] {
  return messages.map((message, index) => {
    const last = index === messages.length - 1
    const parts = message.parts.filter((part) => {
      if (!isToolUIPart(part)) return true
      if (part.state === "output-available" && part.preliminary) return false
      return (
        DONE.has(part.state) || (last && part.state === "approval-responded")
      )
    })
    return parts.length === message.parts.length
      ? message
      : { ...message, parts }
  })
}
