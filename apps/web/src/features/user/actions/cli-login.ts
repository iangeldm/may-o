"use server"

import type { Route } from "next"
import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { readApiUrl } from "@/libs/api/create-api"
import { api, apiError } from "@/libs/api/server"
import type { AuthSession } from "@/libs/session"
import type { ActionResult } from "@/types/action-result"

/*
 * Autorizar `mayo` (la terminal) desde la web. Se entra otra vez (Google o
 * contraseña) y esa sesión NUEVA es la que recibe la terminal: la de este
 * navegador no se toca ni se comparte. Las cookies no cambian.
 */

const DONE = "Listo. Vuelve a la terminal: mayo ya entró con tu cuenta."

/** Lo que la terminal mostró: qué equipo lo pide y cuándo. */
export async function peekCliLogin(
  code: string
): Promise<{ userCode: string; label: string; createdAt: string } | null> {
  const found = await api
    .get<{ userCode?: string; label?: string; createdAt?: string }>(
      `/auth/device/${encodeURIComponent(code)}`
    )
    .catch(() => null)
  return found?.userCode
    ? {
        userCode: found.userCode,
        label: found.label ?? "",
        createdAt: found.createdAt ?? ""
      }
    : null
}

async function approve(
  userCode: string,
  session: Omit<AuthSession, "user">
): Promise<ActionResult> {
  const result = await api
    .post<{ ok?: boolean; error?: string }>(
      "/auth/device/approve",
      {
        userCode,
        refreshToken: session.refreshToken,
        expiresAt: session.expiresAt
      },
      { headers: { Authorization: `Bearer ${session.accessToken}` } }
    )
    .catch(apiError)
  return result.ok ? { message: DONE } : { error: result.error }
}

/** Con correo y contraseña (el formulario de /cli). */
export async function approveCliWithPassword(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const userCode = String(formData.get("userCode") ?? "")
  const email = String(formData.get("email") ?? "")
  const signedIn = await api
    .post<ActionResult & { session?: AuthSession }>("/auth/sign-in", {
      email,
      password: formData.get("password") ?? ""
    })
    .catch(apiError)
  if (!signedIn.session) return { ...signedIn, fields: { email } }
  return approve(userCode, signedIn.session)
}

/** Con Google: vuelve a /cli/callback con la sesión nueva en el fragmento. */
export async function approveCliWithGoogle(formData: FormData): Promise<void> {
  const userCode = encodeURIComponent(String(formData.get("userCode") ?? ""))
  const returnTo = encodeURIComponent(
    `${SITE.site.url}${SITE.routes.cliCallback}?code=${userCode}`
  )
  redirect(`${readApiUrl()}/api/auth/google?returnTo=${returnTo}` as Route)
}

/** La sesión con la que volvió Google (la lee /cli/callback del fragmento). */
export async function approveCliSession(input: {
  userCode: string
  accessToken: string
  refreshToken: string
  expiresAt: number
}): Promise<ActionResult> {
  return approve(input.userCode, input)
}

/** "No fui yo": el código ya no sirve. Necesita la sesión de este navegador. */
export async function denyCliLogin(formData: FormData): Promise<void> {
  await api
    .post("/auth/device/deny", { userCode: formData.get("userCode") ?? "" })
    .catch(() => undefined)
  redirect(`${SITE.routes.cli}?denied=1` as Route)
}
