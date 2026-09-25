"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/**
 * Retira una extensión propia. Quienes la instalaron pierden sus skills y
 * conexiones (cascada).
 */
export async function deletePlugin(pluginId: string): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("plugins")
    .delete()
    .eq("id", pluginId)
    .eq("author_id", user.id)
  if (error) return { error: "No pudimos eliminar la extensión." }

  revalidatePath(SITE.routes.extensions, "layout")
  return {}
}
