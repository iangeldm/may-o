"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/** Activa o apaga una conexión (apagada, sus herramientas no se ofrecen). */
export async function toggleConnection(
  connectionId: string,
  enabled: boolean
): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("mcp_connections")
    .update({ enabled, updated_at: new Date().toISOString() })
    .eq("id", connectionId)
    .eq("user_id", user.id)
  if (error) return { error: SAVE_ERROR }

  revalidatePath(SITE.routes.extensions, "layout")
  return {}
}
