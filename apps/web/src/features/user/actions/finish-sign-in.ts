"use server"

import { api } from "@/libs/api/server"
import { type AuthSession, saveSession } from "@/libs/session"

/**
 * Guarda la sesión con la que volvió "Entrar con Google" (`/auth/callback`).
 * Antes se prueba con May-O Server: un enlace con un token ajeno no entra.
 */
export async function finishSignIn(input: {
  accessToken: string
  refreshToken: string
  expiresAt: number
}): Promise<boolean> {
  const profile = await api
    .get<{ id: string; email: string }>("/profile", {
      headers: { Authorization: `Bearer ${input.accessToken}` }
    })
    .catch(() => null)
  if (!profile) return false

  const session: AuthSession = {
    ...input,
    user: { id: profile.id, email: profile.email }
  }
  await saveSession(session)
  return true
}
