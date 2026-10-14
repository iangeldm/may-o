import type { RequestAuth } from "@/types/auth"
import type { Database } from "@/types/database.types"

export type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"]

/** La fila de `profiles` de quien llama. */
export class ProfileModel {
  static async find(auth: RequestAuth): Promise<ProfileRow | null> {
    const { data } = await auth.supabase
      .from("profiles")
      .select("*")
      .eq("id", auth.user.id)
      .maybeSingle()
    return data
  }

  /** La memoria de la persona y si la tiene prendida. */
  static async findMemory(
    auth: RequestAuth
  ): Promise<{ memory: string; enabled: boolean } | null> {
    const { data } = await auth.supabase
      .from("profiles")
      .select("memory, memory_enabled")
      .eq("id", auth.user.id)
      .maybeSingle()
    return data ? { memory: data.memory, enabled: data.memory_enabled } : null
  }

  static async updateMemory(auth: RequestAuth, memory: string): Promise<void> {
    await auth.supabase
      .from("profiles")
      .update({ memory, memory_updated_at: new Date().toISOString() })
      .eq("id", auth.user.id)
  }

  /**
   * Cambia columnas del perfil. Devuelve el código de Postgres si falló
   * ("23505" = el @usuario ya es de otra persona), `null` si salió bien.
   */
  static async update(
    auth: RequestAuth,
    changes: Database["public"]["Tables"]["profiles"]["Update"]
  ): Promise<string | null> {
    const { error } = await auth.supabase
      .from("profiles")
      .update({ ...changes, updated_at: new Date().toISOString() })
      .eq("id", auth.user.id)
    return error ? error.code || "error" : null
  }
}
