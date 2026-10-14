import type { UIMessage } from "ai"

/** El texto de un mensaje (sin archivos ni razonamiento). */
export function messageText(message: UIMessage | undefined): string {
  return (message?.parts ?? [])
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("")
}
