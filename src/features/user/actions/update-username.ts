"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/**
 * Cambia el @usuario. Se guarda sin la @ y en minúsculas ("@Ana_Dev" → "ana_dev").
 * El código 23505 significa que otra persona ya lo usa.
 */
export async function updateUsername(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const raw = String(formData.get("username") ?? "").trim()
  const fields = { username: raw }

  if (!raw.startsWith("@")) {
    return {
      error: "El nombre de usuario empieza con @, p. ej. @ana_dev.",
      fields
    }
  }
  const username = raw.slice(1).toLowerCase()
  const { usernameMinLength: min, usernameMaxLength: max } = SITE.limits.account
  if (!new RegExp(`^[a-z0-9_]{${min},${max}}$`).test(username)) {
    return {
      error: `Usa de ${min} a ${max} letras, números o _ (sin espacios ni tildes).`,
      fields
    }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("profiles")
    .update({ username, updated_at: new Date().toISOString() })
    .eq("id", user.id)
  if (error?.code === "23505") {
    return { error: `@${username} ya está en uso.`, fields }
  }
  if (error) return { error: SAVE_ERROR }

  revalidatePath(SITE.routes.chat, "layout")
  return { message: `Ahora eres @${username}.` }
}
