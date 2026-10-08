import { SITE } from "@/config/site"
import { apiHeaders, apiUrl } from "@/libs/api"
import { cleanTitle } from "./messages"

/**
 * Pide el nombre de una conversación nueva y lo va entregando mientras llega
 * (`onText`). Devuelve el título final, o `null` si no se pudo.
 */
export async function streamTitle(
  chatId: string,
  model: string,
  onText: (title: string) => void
): Promise<string | null> {
  try {
    const response = await fetch(apiUrl(SITE.routes.api.title), {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await apiHeaders()) },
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
