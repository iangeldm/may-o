import type { LanguageModelUsage } from "ai"
import type { RequestAuth } from "@/types/auth"

/** Una fila de `usage_events`: tokens y costo de una respuesta. */
export interface UsageEvent {
  model: string
  usage?: LanguageModelUsage
  cost?: number | null
}

/** El uso de IA (pestaña Uso; sobrevive al borrar conversaciones). */
export class UsageEventModel {
  static async insert(
    auth: RequestAuth,
    { model, usage, cost }: UsageEvent
  ): Promise<void> {
    await auth.supabase.from("usage_events").insert({
      model,
      input_tokens: usage?.inputTokens ?? 0,
      output_tokens: usage?.outputTokens ?? 0,
      reasoning_tokens: usage?.outputTokenDetails?.reasoningTokens ?? 0,
      cost: cost ?? null
    })
  }

  /** Uso por modelo (vista `usage_by_model`), del más usado al menos usado. */
  static async byModel(auth: RequestAuth) {
    const { data } = await auth.supabase
      .from("usage_by_model")
      .select("*")
      .eq("user_id", auth.user.id)

    return (data ?? [])
      .map((row) => ({
        model: row.model ?? "",
        answers: row.answers ?? 0,
        inputTokens: Number(row.input_tokens ?? 0),
        outputTokens: Number(row.output_tokens ?? 0),
        reasoningTokens: Number(row.reasoning_tokens ?? 0),
        cost: row.cost === null ? null : Number(row.cost),
        lastUsedAt: row.last_used_at
      }))
      .sort(
        (a, b) =>
          b.inputTokens + b.outputTokens - (a.inputTokens + a.outputTokens)
      )
  }
}
