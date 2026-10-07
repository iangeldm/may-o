"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import type { Json } from "@/libs/supabase/database.types"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"
import { type RoutineInput, routineSchema } from "../libs/routines"

/** Crea una rutina de voz (`id` null) o cambia una existente. */
export async function saveRoutine(
  id: string | null,
  input: RoutineInput
): Promise<ActionResult> {
  const parsed = routineSchema.safeParse(input)
  if (!parsed.success)
    return { error: "Revisa el nombre, las frases y los pasos." }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const row = {
    ...parsed.data,
    // Ya validado por zod: es JSON.
    steps: parsed.data.steps as Json,
    updated_at: new Date().toISOString()
  }
  const { error } = id
    ? await supabase
        .from("voice_routines")
        .update(row)
        .eq("id", id)
        .eq("user_id", user.id)
    : await supabase.from("voice_routines").insert(row)
  if (error) return { error: SAVE_ERROR }

  revalidatePath(SITE.routes.pulse)
  return { message: "Rutina guardada." }
}
