"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/**
 * Deja una herramienta permitida "siempre": desde ahora se usa sin pedir
 * permiso. Se quita en Extensiones → Conectores → Permisos.
 */
export async function allowTool(tool: string): Promise<ActionResult> {
  const name = tool.trim()
  if (!name || name.length > 128) return { error: "Herramienta no válida." }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("tool_permissions")
    .upsert({ user_id: user.id, tool: name }, { ignoreDuplicates: true })
  if (error) return { error: SAVE_ERROR }

  revalidatePath(SITE.routes.extensions, "layout")
  return {}
}
