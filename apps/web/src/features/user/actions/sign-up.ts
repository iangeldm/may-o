"use server"

import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import { type AuthSession, saveSession } from "@/libs/session"
import type { ActionResult } from "@/types/action-result"

/**
 * Crea la cuenta (el servidor guarda el nombre y la versión de los términos
 * aceptados). Si Supabase pide confirmar el correo, aún no hay sesión.
 */
export async function signUp(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const result = await api
    .post<ActionResult & { session?: AuthSession }>(
      "/auth/sign-up",
      Object.fromEntries(formData)
    )
    .catch(apiError)
  if (!result.session) return result

  await saveSession(result.session)
  redirect(SITE.routes.chat)
}
