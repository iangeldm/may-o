import { SITE } from "@/config/site"
import { apiFetch } from "@/libs/api"
import { cleanTitle } from "../libs/messages"

/**
 * Port de may-o/src/features/chat/libs/stream-title.ts: pide el nombre de una
 * conversación nueva y lo va entregando mientras llega. Devuelve el título
 * final, o `null` si no se pudo.
 */
export async function streamTitle(
  chatId: string,
  model: string,
  onText: (title: string) => void
): Promise<string | null> {
  try {
    const response = await apiFetch(SITE.routes.api.title, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chatId, model })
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
