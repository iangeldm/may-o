"use server"

import type { MonthSpend } from "@/libs/ai/spend"
import { api } from "@/libs/api/server"

/** Lo gastado este mes y los límites de gasto, con cuánto lleva cada uno. */
export async function getSpendLimits(): Promise<MonthSpend> {
  return api
    .get<MonthSpend>("/spend-limits")
    .catch(() => ({ spent: {}, statuses: [] }))
}
