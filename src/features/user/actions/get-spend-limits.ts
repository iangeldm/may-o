"use server"

import { getMonthSpend } from "@/libs/ai/server/spend-limits"
import type { MonthSpend } from "@/libs/ai/spend"

/**
 * Lo gastado este mes y los límites de gasto, con cuánto lleva cada uno. La
 * sesión la revisa `getMonthSpend`, que también usa el chat antes de responder.
 */
export async function getSpendLimits(): Promise<MonthSpend> {
  return getMonthSpend()
}
