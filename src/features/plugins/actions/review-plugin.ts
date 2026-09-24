"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { getProfile } from "@/libs/profile"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/**
 * Aprueba o rechaza un plugin en revisión (solo admins; RLS también lo
 * exige). Solo decide sobre la versión que el admin vio (`reviewedAt` =
 * su `updated_at`): si el autor la cambió después, hay que revisarla otra vez.
 */
export async function reviewPlugin(
  pluginId: string,
  reviewedAt: string,
  decision: "published" | "rejected",
  note: string
): Promise<ActionResult> {
  const profile = await getProfile()
  if (!profile) return { error: NO_SESSION }
  if (!profile.isAdmin) return { error: "Solo un administrador puede revisar." }

  const reviewNote = note.trim().slice(0, SITE.limits.plugins.reviewNoteLength)
  if (decision === "rejected" && !reviewNote) {
    return { error: "Escribe por qué lo rechazas; el autor lo verá." }
  }

  const { supabase } = await getSession()
  const now = new Date().toISOString()
  const { data, error } = await supabase
    .from("plugins")
    .update({
      status: decision,
      review_note: reviewNote || null,
      updated_at: now,
      ...(decision === "published" ? { published_at: now } : {})
    })
    .eq("id", pluginId)
    .eq("status", "pending")
    .eq("updated_at", reviewedAt)
    .select("id")
  if (error) return { error: SAVE_ERROR }
  if (!data?.length) {
    return {
      error:
        "La extensión cambió o ya no está en revisión. Recarga la página y revísala de nuevo."
    }
  }

  revalidatePath(SITE.routes.extensions, "layout")
  return {
    message:
      decision === "published" ? "Extensión publicada." : "Extensión rechazada."
  }
}
