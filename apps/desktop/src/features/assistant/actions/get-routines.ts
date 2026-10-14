"use server"

import { api } from "@/libs/api/server"
import { type Routine, routineStepSchema } from "../libs/routines"

/** Una rutina tal como la guarda el servidor. */
interface RoutineRow {
  id: string
  name: string
  phrases: string[]
  steps: unknown
  enabled: boolean
}

/** Las rutinas de voz de la persona (`[]` sin sesión). */
export async function getRoutines(): Promise<Routine[]> {
  const rows = await api.get<RoutineRow[]>("/routines").catch(() => [])

  return rows.map((row) => ({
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
