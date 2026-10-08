import { Chat } from "@ai-sdk/react"
import { DefaultChatTransport } from "ai"
import { SITE } from "@/config/site"
import { apiHeaders, apiUrl } from "@/libs/api"
import type { BattleMessage } from "../types"

// Cada carril manda solo su modelo y el prompt de la ronda.
const transport = new DefaultChatTransport<BattleMessage>({
  api: apiUrl(SITE.routes.api.battle),
  headers: apiHeaders,
  prepareSendMessagesRequest: ({ body }) => ({ body: body ?? {} })
})

interface BattleRequest {
  modelId: string
  prompt: string
  webMode: boolean
  /** Instrucciones avanzadas (vacío = las de siempre). */
  instructions: string
}

function requestBody({
  modelId,
  prompt,
  webMode,
  instructions
}: BattleRequest) {
  return { body: { model: modelId, prompt, webMode, instructions } }
}

/**
 * Crea el chat de un modelo y envía el reto. Se llama desde el clic, no desde
 * un efecto: una sola petición por modelo.
 */
export function startBattleChat(request: BattleRequest): Chat<BattleMessage> {
  const chat = new Chat<BattleMessage>({ transport })
  void chat.sendMessage({ text: request.prompt }, requestBody(request))
  return chat
}

/** Vuelve a mandar el reto a un modelo (tras un error o si se detuvo). */
export function retryBattleChat(
  chat: Chat<BattleMessage>,
  request: BattleRequest
): void {
  void chat.regenerate(requestBody(request))
}
