import { SITE } from "@/config/site"
import { cleanTitle } from "./messages"

/**
 * Pide el nombre de una conversación nueva y lo va entregando mientras llega
 * (`onText`). Devuelve el título final, o `null` si no se pudo.
 */
export async function streamTitle(
  chatId: string,
  model: string,
  onText: (title: string) => void,
  /** Una conversación de Work (guardada en el equipo). */
  local = false
): Promise<string | null> {
  try {
    const response = await fetch(SITE.routes.api.title, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chatId, model, local })
    })
    if (!response.ok || !response.body) return null

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let text = ""
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      text += decoder.decode(value, { stream: true })
      const title = cleanTitle(text)
      if (title) onText(title)
    }
    return cleanTitle(text) || null
  } catch {
    return null
  }
}
