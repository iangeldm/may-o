"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/** Quita la clave de un proveedor (`providerId` llega con `.bind`). */
export async function removeProviderKey(
  providerId: string
): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("provider_keys")
    .delete()
    .eq("user_id", user.id)
    .eq("provider", providerId)
  if (error) return { error: SAVE_ERROR }

  revalidatePath(SITE.routes.chat, "layout")
  return { message: "Proveedor desconectado." }
}
