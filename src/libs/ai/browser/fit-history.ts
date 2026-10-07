/** Un mensaje en texto, como lo recibe un modelo del navegador. */
export interface BrowserTurnMessage {
  role: "system" | "user" | "assistant"
  content: string
}

// Unos 4 caracteres por token: una estimación que alcanza para no pasarse.
const CHARS_PER_TOKEN = 4

/**
 * Deja las instrucciones y los mensajes más nuevos que caben en el contexto
 * del modelo, con `reserve` tokens libres para la respuesta. Las
 * instrucciones se recortan si ellas solas no caben.
 */
export function fitHistory(
  system: string,
  history: BrowserTurnMessage[],
  contextTokens: number,
  reserve = 1024
): BrowserTurnMessage[] {
  const budget = Math.max(contextTokens - reserve, 0) * CHARS_PER_TOKEN
  const systemText = system.slice(0, Math.floor(budget / 2))
  let left = budget - systemText.length

  const kept: BrowserTurnMessage[] = []
  for (const message of [...history].reverse()) {
    if (message.content.length > left) {
      // El último mensaje siempre va, aunque haya que cortarlo.
      if (kept.length === 0) {
        const tail = left > 0 ? message.content.slice(-left) : ""
        kept.push({ ...message, content: tail })
      }
      break
    }
    kept.push(message)
    left -= message.content.length
  }

  return [{ role: "system", content: systemText }, ...kept.reverse()]
}
