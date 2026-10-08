import type { LanguageModelUsage } from "ai"
import { BaseModel } from "./base.model"

/** Una fila de `usage_events`: tokens y costo de una respuesta. */
export interface UsageEvent {
  model: string
  usage?: LanguageModelUsage
  cost?: number | null
}

/** El uso de IA (pestaña Uso; sobrevive al borrar conversaciones). */
export class UsageEventModel extends BaseModel {
  async insert({ model, usage, cost }: UsageEvent): Promise<void> {
    await this.db.from("usage_events").insert({
      model,
      input_tokens: usage?.inputTokens ?? 0,
      output_tokens: usage?.outputTokens ?? 0,
      reasoning_tokens: usage?.outputTokenDetails?.reasoningTokens ?? 0,
      cost: cost ?? null
    })
  }
}
