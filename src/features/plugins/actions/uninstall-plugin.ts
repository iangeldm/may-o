"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"
import { removeInstalled } from "../libs/install"

/** Desinstala un plugin: borra sus skills y conexiones de la cuenta. */
export async function uninstallPlugin(pluginId: string): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  await removeInstalled(supabase, user.id, pluginId)

  revalidatePath(SITE.routes.extensions, "layout")
  return { message: "Extensión desinstalada." }
}
