"use server"

import { getSession } from "@/libs/supabase/session"
import { type Routine, routineStepSchema } from "../libs/routines"

/** Las rutinas de voz de la persona (`[]` sin sesión). */
export async function getRoutines(): Promise<Routine[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("voice_routines")
    .select("id, name, phrases, steps, enabled")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    phrases: row.phrases,
    enabled: row.enabled,
    // Un paso que ya no es válido (p. ej. una acción que se quitó) se salta.
    steps: (Array.isArray(row.steps) ? row.steps : []).flatMap((step) => {
      const parsed = routineStepSchema.safeParse(step)
      return parsed.success ? [parsed.data] : []
    })
  }))
}
