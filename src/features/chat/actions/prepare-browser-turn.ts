"use server"

import type { BrowserTurnMessage } from "@/libs/ai/browser/fit-history"
import { api, apiError } from "@/libs/api/server"
import type {
  AnswerVersion,
  ChatMessage,
  PermissionMode,
  TurnTrigger
} from "../types"

/** Lo mismo que un turno de `/api/chat`, menos lo que pone el servidor. */
interface BrowserTurnInput {
  id: string
  message: ChatMessage
  trigger: TurnTrigger
  projectId?: string
  permissionMode?: PermissionMode
  skillId?: string
  edit?: boolean
  voice?: boolean
}

type BrowserTurn =
  | {
      system: string
      history: BrowserTurnMessage[]
      versions: AnswerVersion[]
    }
  | { error: string }

/**
 * Un modelo del navegador escribe la respuesta en tu equipo: el servidor hace
 * lo demás (guardar la pregunta, el historial y las instrucciones, sin
 * herramientas). Lo mismo que `/api/chat` antes de responder.
 */
export async function prepareBrowserTurn(
  input: BrowserTurnInput
): Promise<BrowserTurn> {
  return api.post<BrowserTurn>("/chats/browser-turn", input).catch(apiError)
}
