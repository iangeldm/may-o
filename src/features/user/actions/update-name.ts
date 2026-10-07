"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/** Tu nombre (se ve en el menú y la IA lo usa si no elegiste apodo). */
export async function updateName(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const fullName = String(formData.get("fullName") ?? "").trim()
  const fields = { fullName }
  if (!fullName) return { error: "Escribe tu nombre.", fields }
  if (fullName.length > SITE.limits.account.nameMaxLength) {
    return { error: "El nombre es demasiado largo.", fields }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("profiles")
    .update({ full_name: fullName, updated_at: new Date().toISOString() })
    .eq("id", user.id)
  if (error) return { error: SAVE_ERROR, fields }

  revalidatePath(SITE.routes.chat, "layout")
  return { message: "Nombre guardado." }
}
