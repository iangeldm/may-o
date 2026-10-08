import type { SpendLimit } from "@/libs/ai/spend"
import type { RequestAuth } from "@/types/auth"

/** Los límites de gasto mensuales (`spend_limits`) y lo gastado. */
export class SpendLimitModel {
  static async list(auth: RequestAuth): Promise<SpendLimit[]> {
    const { data } = await auth.supabase
      .from("spend_limits")
      .select("scope, amount")
      .eq("user_id", auth.user.id)
    return (data ?? []).map((row) => ({
      scope: row.scope,
      amount: Number(row.amount)
    }))
  }

  /** Lo gastado por modelo desde `since` (RPC `spend_by_model`, security invoker). */
  static async spentByModel(
    auth: RequestAuth,
    since: string
  ): Promise<{ model: string; cost: number }[]> {
    const { data } = await auth.supabase.rpc("spend_by_model", {
      p_since: since
    })
    return data ?? []
  }

  /** Crea o cambia un límite ("all" o un proveedor); `false` si falló. */
  static async save(
    auth: RequestAuth,
    scope: string,
    amount: number
  ): Promise<boolean> {
    const { error } = await auth.supabase.from("spend_limits").upsert(
      {
        user_id: auth.user.id,
        scope,
        amount,
        updated_at: new Date().toISOString()
      },
      { onConflict: "user_id,scope" }
    )
    return !error
  }

  static async delete(auth: RequestAuth, scope: string): Promise<boolean> {
    const { error } = await auth.supabase
      .from("spend_limits")
      .delete()
      .eq("user_id", auth.user.id)
      .eq("scope", scope)
    return !error
  }
}
