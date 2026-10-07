"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/** Borra una rutina de voz. */
export async function removeRoutine(id: string): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("voice_routines")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos borrar la rutina." }

  revalidatePath(SITE.routes.pulse)
  return {}
}
