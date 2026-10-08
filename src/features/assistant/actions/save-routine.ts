"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"
import { type RoutineInput, routineSchema } from "../libs/routines"

/** Crea una rutina de voz (`id` null) o cambia una existente. */
export async function saveRoutine(
  id: string | null,
  input: RoutineInput
): Promise<ActionResult> {
  // Las acciones del computador solo las conoce el escritorio: se validan aquí.
  const parsed = routineSchema.safeParse(input)
  if (!parsed.success)
    return { error: "Revisa el nombre, las frases y los pasos." }

  const routine = parsed.data
  const result = await (
    id
      ? api.put<ActionResult>(`/routines/${id}`, { routine })
      : api.post<ActionResult>("/routines", { routine })
  ).catch(apiError)
  revalidatePath(SITE.routes.pulse)
  return result
}
