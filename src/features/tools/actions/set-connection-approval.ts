"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"
import { APPROVAL_MODES } from "../libs/tool-names"
import type { ApprovalMode } from "../types"

/** Cambia cuándo pide permiso una conexión antes de usar sus herramientas. */
export async function setConnectionApproval(
  connectionId: string,
  approval: ApprovalMode
): Promise<ActionResult> {
  if (!APPROVAL_MODES.some((mode) => mode.value === approval)) {
    return { error: "Opción no válida." }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("mcp_connections")
    .update({ approval, updated_at: new Date().toISOString() })
    .eq("id", connectionId)
    .eq("user_id", user.id)
  if (error) return { error: SAVE_ERROR }

  revalidatePath(SITE.routes.extensions, "layout")
  return {}
}
