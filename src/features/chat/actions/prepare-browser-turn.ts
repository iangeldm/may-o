"use server"

import type { BrowserTurnMessage } from "@/libs/ai/browser/fit-history"
import { getProviderCredentials } from "@/libs/ai/server/credentials"
import { getProfile } from "@/libs/profile"
import { NO_SESSION } from "@/libs/supabase/session"
import { toTranscript } from "../libs/messages"
import { type TurnInput, prepareTurn } from "../libs/prepare-turn"
import type { AnswerVersion } from "../types"

/** Lo mismo que un turno de `/api/chat`, menos lo que pone el servidor. */
type BrowserTurnInput = Omit<
  TurnInput,
  "profile" | "canUseTools" | "credentials"
>

type BrowserTurn =
  | {
      system: string
      history: BrowserTurnMessage[]
      versions: AnswerVersion[]
    }
  | { error: string }

/**
 * Un modelo del navegador escribe la respuesta en tu equipo: aquí se hace lo
 * demás (guardar la pregunta, el historial y las instrucciones, sin
 * herramientas). Lo mismo que `/api/chat` antes de responder.
 */
export async function prepareBrowserTurn(
  input: BrowserTurnInput
): Promise<BrowserTurn> {
  const files = input.message.parts.some((part) => part.type === "file")
  if (files) return { error: "Los modelos del navegador solo leen texto." }

  const profile = await getProfile()
  if (!profile) return { error: NO_SESSION }

  const turn = await prepareTurn({
    ...input,
    profile,
    canUseTools: false,
    // Los documentos de un proyecto se buscan con tus claves si las hay.
    credentials: await getProviderCredentials()
  })
  if (!turn) return { error: "No encontramos esta conversación." }

  const history = toTranscript(turn.messages)
    .filter((line) => line.text.trim())
    .map((line) => ({ role: line.role, content: line.text }))

  return { system: turn.system, history, versions: turn.versions }
}
