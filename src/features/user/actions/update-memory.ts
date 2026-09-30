"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

const { memoryChars } = SITE.limits.personalization

/** Guarda la memoria (editada a mano), la prende o apaga, o la borra (`intent=clear`). */
export async function updateMemory(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const clear = formData.get("intent") === "clear"
  const enabled = formData.get("enabled") === "on"
  const memory = clear ? "" : String(formData.get("memory") ?? "").trim()
  if (memory.length > memoryChars) {
    return {
      error: `La memoria puede tener hasta ${memoryChars} caracteres.`,
      fields: { memory }
    }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("profiles")
    .update({
      memory,
      memory_enabled: enabled,
      memory_updated_at: new Date().toISOString()
    })
    .eq("id", user.id)
  if (error) return { error: SAVE_ERROR, fields: { memory } }

  revalidatePath(SITE.routes.chat, "layout")
  return { message: clear ? "Memoria borrada." : "Memoria guardada." }
}
