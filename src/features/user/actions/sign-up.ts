"use server"

import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { createClient } from "@/libs/supabase/server"
import type { ActionResult } from "@/types/action-result"

/**
 * Crea una cuenta. El nombre va en los metadatos y el trigger lo copia a `profiles`.
 * Si Supabase pide confirmar el correo, aún no hay sesión: se avisa.
 */
export async function signUp(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const fullName = String(formData.get("fullName") ?? "").trim()
  const email = String(formData.get("email") ?? "").trim()
  const password = String(formData.get("password") ?? "")
  const fields = { fullName, email }

  if (!fullName || !email || !password) {
    return { error: "Completa tu nombre, tu correo y una contraseña.", fields }
  }
  const { passwordMinLength } = SITE.limits.account
  if (password.length < passwordMinLength) {
    return {
      error: `La contraseña debe tener al menos ${passwordMinLength} caracteres.`,
      fields
    }
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } }
  })

  if (error) {
    if (error.message.includes("already registered")) {
      return { error: "Ya existe una cuenta con ese correo.", fields }
    }
    if (error.status === 429) {
      return {
        error: "Hay muchos registros seguidos. Espera unos minutos.",
        fields
      }
    }
    return { error: "No pudimos crear la cuenta. Intenta de nuevo.", fields }
  }

  if (!data.session) {
    return { info: "Revisa tu correo para confirmar la cuenta." }
  }

  redirect(SITE.routes.chat)
}
