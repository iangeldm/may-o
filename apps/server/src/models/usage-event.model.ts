import type { LanguageModelUsage } from "ai"
import type { RequestAuth } from "@/types/auth"

/** De dónde viene el uso: lo que responde el servidor o Work del escritorio. */
export type UsageSource = "chat" | "work"

/** Una fila de `usage_events`: tokens y costo de una respuesta. */
export interface UsageEvent {
  model: string
  usage?: LanguageModelUsage
  cost?: number | null
  source?: UsageSource
}

/** El uso de IA (pestaña Uso; sobrevive al borrar conversaciones). */
export class UsageEventModel {
  static async insert(
    auth: RequestAuth,
    { model, usage, cost, source = "chat" }: UsageEvent
  ): Promise<void> {
    await auth.supabase.from("usage_events").insert({
      model,
      source,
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

  /** Lo sumado de un origen (vista `usage_by_source`); ceros si no hay nada. */
  static async bySource(auth: RequestAuth, source: UsageSource) {
    const { data } = await auth.supabase
      .from("usage_by_source")
      .select("*")
      .eq("user_id", auth.user.id)
      .eq("source", source)
      .maybeSingle()

    return {
      answers: data?.answers ?? 0,
      inputTokens: Number(data?.input_tokens ?? 0),
      outputTokens: Number(data?.output_tokens ?? 0),
      reasoningTokens: Number(data?.reasoning_tokens ?? 0),
      cost: data?.cost == null ? null : Number(data.cost),
      lastUsedAt: data?.last_used_at ?? null
    }
  }
}
