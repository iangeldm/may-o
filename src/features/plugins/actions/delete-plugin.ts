"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/**
 * Retira un plugin propio del marketplace. Quienes lo instalaron pierden
 * sus skills y conexiones (se borran en cascada).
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
