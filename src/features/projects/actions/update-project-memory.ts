"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

const { memoryChars } = SITE.limits.projects

/** Guarda la memoria editada a mano (`.bind(null, projectId)`). Vacía = olvidar todo. */
export async function updateProjectMemory(
  projectId: string,
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const memory = String(formData.get("memory") ?? "").trim()
  const fields = { memory }

  if (memory.length > memoryChars) {
    return {
      error: `La memoria puede tener hasta ${memoryChars} caracteres.`,
      fields
    }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION, fields }

  const { error } = await supabase
    .from("projects")
    .update({ memory, memory_updated_at: new Date().toISOString() })
    .eq("id", projectId)
    .eq("user_id", user.id)
  if (error) return { error: SAVE_ERROR, fields }

  revalidatePath(SITE.routes.projects, "layout")
  return { message: memory ? "Memoria guardada." : "Memoria borrada.", fields }
}
