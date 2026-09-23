"use server"

import { getSession } from "@/libs/supabase/session"
import type { ChatMessage } from "../types"

/** Guarda tokens y costo de una respuesta (pestaña Uso; sobrevive al borrar chats). */
export async function recordUsage(
  model: string,
  metadata: ChatMessage["metadata"]
): Promise<void> {
  const { supabase, user } = await getSession()
  if (!user) return

  await supabase.from("usage_events").insert({
    model,
    input_tokens: metadata?.usage?.inputTokens ?? 0,
    output_tokens: metadata?.usage?.outputTokens ?? 0,
    reasoning_tokens: metadata?.usage?.outputTokenDetails?.reasoningTokens ?? 0,
    cost: metadata?.cost ?? null
  })
}
