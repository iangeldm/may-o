"use server"

import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { createClient } from "@/libs/supabase/server"
import type { ActionResult } from "@/types/action-result"

/** Inicia sesión con correo y contraseña y entra al chat. */
export async function signIn(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const email = String(formData.get("email") ?? "").trim()
  const password = String(formData.get("password") ?? "")
  const fields = { email }

  if (!email || !password) {
    return { error: "Escribe tu correo y tu contraseña.", fields }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    return { error: "El correo o la contraseña no son correctos.", fields }
  }

  redirect(SITE.routes.chat)
}
