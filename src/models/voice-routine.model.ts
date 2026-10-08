import type { RequestAuth } from "@/types/auth"
import type { Json } from "@/types/database.types"

/** Lo que se guarda de una rutina. */
export interface RoutineWrite {
  name: string
  phrases: string[]
  steps: Json
  enabled: boolean
}

/** Las rutinas de voz del escritorio (`voice_routines`) de quien llama. */
export class VoiceRoutineModel {
  static async list(auth: RequestAuth) {
    const { data } = await auth.supabase
      .from("voice_routines")
      .select("id, name, phrases, steps, enabled")
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: true })
    return data ?? []
  }

  /** Crea (`id` null) o cambia una rutina; `false` si falló. */
  static async save(
    auth: RequestAuth,
    id: string | null,
    row: RoutineWrite
  ): Promise<boolean> {
    const values = { ...row, updated_at: new Date().toISOString() }
    const { error } = id
      ? await auth.supabase
          .from("voice_routines")
          .update(values)
          .eq("id", id)
          .eq("user_id", auth.user.id)
      : await auth.supabase.from("voice_routines").insert(values)
    return !error
  }

  static async delete(auth: RequestAuth, id: string): Promise<boolean> {
    const { error } = await auth.supabase
      .from("voice_routines")
      .delete()
      .eq("id", id)
      .eq("user_id", auth.user.id)
    return !error
  }
}
