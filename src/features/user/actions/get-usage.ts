"use server"

import { getSession } from "@/libs/supabase/session"
import type { ModelUsage } from "../types"

/** Uso por modelo (tokens y costo), del más usado al menos usado. */
export async function getUsage(): Promise<ModelUsage[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("usage_by_model")
    .select("*")
    .eq("user_id", user.id)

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
