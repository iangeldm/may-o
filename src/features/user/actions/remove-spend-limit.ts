"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/** Quita un límite de gasto ("all" o el id de un proveedor). */
export async function removeSpendLimit(scope: string): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("spend_limits")
    .delete()
    .eq("user_id", user.id)
    .eq("scope", scope)
  if (error) return { error: SAVE_ERROR }

  revalidatePath(SITE.routes.chat, "layout")
  return { message: "Límite quitado." }
}
