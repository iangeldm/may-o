"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/** Dónde vale el filtro de modelos: chat y proyectos, o también la batalla. */
export async function updateModelFilter(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const inBattle = formData.get("inBattle") === "on"

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("profiles")
    .update({
      hide_models_in_battle: inBattle,
      updated_at: new Date().toISOString()
    })
    .eq("id", user.id)
  if (error) return { error: SAVE_ERROR }

  revalidatePath(SITE.routes.chat, "layout")
  return {
    message: inBattle
      ? "El filtro vale también en la batalla."
      : "El filtro vale solo en el chat y los proyectos."
  }
}
