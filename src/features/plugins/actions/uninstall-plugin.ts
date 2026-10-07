"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"
import { removeInstalled } from "../libs/install"

/** Desinstala un plugin: borra sus skills y conexiones de la cuenta. */
export async function uninstallPlugin(pluginId: string): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const removed = await removeInstalled(supabase, user.id, pluginId)
  if (!removed) return { error: SAVE_ERROR }

  revalidatePath(SITE.routes.extensions, "layout")
  return { message: "Extensión desinstalada." }
}
