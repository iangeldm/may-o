"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/** Quita un permiso "siempre": la herramienta vuelve a pedir permiso. */
export async function revokeToolPermission(
  tool: string
): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("tool_permissions")
    .delete()
    .eq("user_id", user.id)
    .eq("tool", tool)
  if (error) return { error: SAVE_ERROR }

  revalidatePath(SITE.routes.extensions, "layout")
  return {}
}
