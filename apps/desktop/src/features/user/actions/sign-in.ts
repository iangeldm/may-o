"use server"

import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import { type AuthSession, saveSession } from "@/libs/session"
import type { ActionResult } from "@/types/action-result"

/** Inicia sesión con correo y contraseña y entra al chat. */
export async function signIn(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const result = await api
    .post<ActionResult & { session?: AuthSession }>(
      "/auth/sign-in",
      Object.fromEntries(formData)
    )
    .catch(apiError)
  if (!result.session) return result

  await saveSession(result.session)
  redirect(SITE.routes.chat)
}
