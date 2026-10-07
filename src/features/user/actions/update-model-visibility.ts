"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/** Muestra u oculta los modelos de pago de OpenRouter (el checkbox solo llega si está marcado). */
export async function updateModelVisibility(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const showPaidModels = formData.get("showPaidModels") === "on"

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("profiles")
    .update({
      show_paid_models: showPaidModels,
      updated_at: new Date().toISOString()
    })
    .eq("id", user.id)
  if (error) return { error: SAVE_ERROR }

  revalidatePath(SITE.routes.chat, "layout")
  return {
    message: showPaidModels
      ? "Ahora ves todos los modelos de OpenRouter."
      : "Ahora ves solo los modelos gratuitos."
  }
}
