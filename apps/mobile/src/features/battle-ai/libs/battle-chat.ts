import { Chat } from "@ai-sdk/react"
import { DefaultChatTransport } from "ai"
import { SITE } from "@/config/site"
import { apiFetch, apiUrl } from "@/libs/api"
import type { Palette } from "@/theme"
import type { BattleMessage } from "../types"

/*
 * Port de may-o/src/features/battle-ai/libs/battle-chat.ts: cada carril va a
 * /api/battle de la web con el token de la sesión.
 */

// Cada carril manda solo su modelo y el prompt de la ronda.
const transport = new DefaultChatTransport<BattleMessage>({
  api: apiUrl(SITE.routes.api.battle),
  fetch: apiFetch,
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

/** Crea el chat de un modelo y envía el reto (desde el toque, no un efecto). */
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

/**
 * El color de una serie. La web lo da como `var(--series-n)` (series.ts);
 * aquí se toma de la paleta del tema.
 */
export function paletteColor(color: string, colors: Palette): string {
  const match = /^var\(--series-(\d+)\)$/.exec(color)
  return match ? colors.series[(Number(match[1]) - 1) % 8] : color
}
