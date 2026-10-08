import type { Database } from "@/types/database.types"
import { BaseModel } from "./base.model"

export type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"]

/** La fila de `profiles` de quien llama. */
export class ProfileModel extends BaseModel {
  async find(): Promise<ProfileRow | null> {
    const { data } = await this.db
      .from("profiles")
      .select("*")
      .eq("id", this.userId)
      .maybeSingle()
    return data
  }

  /** La memoria de la persona y si la tiene prendida. */
  async findMemory(): Promise<{ memory: string; enabled: boolean } | null> {
    const { data } = await this.db
      .from("profiles")
      .select("memory, memory_enabled")
      .eq("id", this.userId)
      .maybeSingle()
    return data ? { memory: data.memory, enabled: data.memory_enabled } : null
  }

  async updateMemory(memory: string): Promise<void> {
    await this.db
      .from("profiles")
      .update({ memory, memory_updated_at: new Date().toISOString() })
      .eq("id", this.userId)
  }
}
