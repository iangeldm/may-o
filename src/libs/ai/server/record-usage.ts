import type { LanguageModelUsage } from "ai"
import "server-only"
import { getSession } from "@/libs/supabase/session"

/** Uso y costo de una respuesta (lo que el chat y la batalla guardan en su metadata). */
export interface UsageMetadata {
  usage?: LanguageModelUsage
  cost?: number | null
}

/** Guarda tokens y costo de una respuesta (pestaña Uso; sobrevive al borrar chats). */
export async function recordUsage(
  model: string,
  metadata: UsageMetadata | undefined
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
