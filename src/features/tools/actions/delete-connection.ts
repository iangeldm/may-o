"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/** Borra una conexión MCP con su clave. */
export async function deleteConnection(
  connectionId: string
): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("mcp_connections")
    .delete()
    .eq("id", connectionId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos borrar la conexión." }

  revalidatePath(SITE.routes.extensions, "layout")
  return {}
}
