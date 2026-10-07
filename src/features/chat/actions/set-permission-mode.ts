"use server"

import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"
import type { PermissionMode } from "../types"

/**
 * Cambia el modo de permisos de una conversación. Si aún no existe (nueva),
 * no hace nada: el modo viaja con el primer mensaje.
 */
export async function setPermissionMode(
  chatId: string,
  mode: PermissionMode
): Promise<ActionResult> {
  if (mode !== "manual" && mode !== "auto") {
    return { error: "Modo de permisos no válido." }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("chats")
    .update({ permission_mode: mode })
    .eq("id", chatId)
    .eq("user_id", user.id)
  if (error) return { error: SAVE_ERROR }

  return {}
}
