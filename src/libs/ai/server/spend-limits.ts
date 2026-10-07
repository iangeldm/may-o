import "server-only"
import {
  type MonthSpend,
  monthStart,
  spendByScope,
  spendStatuses
} from "@/libs/ai/spend"
import { getSession } from "@/libs/supabase/session"

/** Lo gastado este mes por quien llama y sus límites (vacío sin sesión). */
export async function getMonthSpend(): Promise<MonthSpend> {
  const { supabase, user } = await getSession()
  if (!user) return { spent: {}, statuses: [] }

  const [{ data: limits }, { data: rows }] = await Promise.all([
    supabase
      .from("spend_limits")
      .select("scope, amount")
      .eq("user_id", user.id),
    supabase.rpc("spend_by_model", { p_since: monthStart() })
  ])

  const spent = spendByScope(rows ?? [])
  const statuses = spendStatuses(
    (limits ?? []).map((row) => ({
      scope: row.scope,
      amount: Number(row.amount)
    })),
    spent
  )
  return { spent, statuses }
}
