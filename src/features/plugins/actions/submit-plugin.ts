"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/**
 * Envía un plugin propio (privado o rechazado) a revisión. Cuando un
 * administrador lo aprueba, aparece en el marketplace para todos.
 */
export async function submitPlugin(pluginId: string): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { data, error } = await supabase
    .from("plugins")
    .update({
      status: "pending",
      review_note: null,
      updated_at: new Date().toISOString()
    })
    .eq("id", pluginId)
    .eq("author_id", user.id)
    .in("status", ["draft", "rejected"])
    .select("id")
  if (error) return { error: SAVE_ERROR }
  if (!data?.length)
    return { error: "Esa extensión ya está en revisión o publicada." }

  revalidatePath(SITE.routes.extensions, "layout")
  return { message: "Enviado a revisión. Te avisamos aquí cuando se publique." }
}
