import type { SpendLimit } from "@/libs/ai/spend"
import { BaseModel } from "./base.model"

/** Los límites de gasto mensuales (`spend_limits`) y lo gastado. */
export class SpendLimitModel extends BaseModel {
  async list(): Promise<SpendLimit[]> {
    const { data } = await this.db
      .from("spend_limits")
      .select("scope, amount")
      .eq("user_id", this.userId)
    return (data ?? []).map((row) => ({
      scope: row.scope,
      amount: Number(row.amount)
    }))
  }

  /** Lo gastado por modelo desde `since` (RPC `spend_by_model`, security invoker). */
  async spentByModel(
    since: string
  ): Promise<{ model: string; cost: number }[]> {
    const { data } = await this.db.rpc("spend_by_model", { p_since: since })
    return data ?? []
  }
}
