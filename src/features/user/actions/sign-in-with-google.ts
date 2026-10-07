"use server"

import type { Route } from "next"
import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { createClient } from "@/libs/supabase/server"

/**
 * Escritorio: Google vuelve a `mayo://auth/callback` (el navegador del sistema
 * abre la app y ella termina en `/auth/callback`, donde está la cookie PKCE).
 * `as Route`: la URL es externa y `typedRoutes` solo conoce las nuestras.
 */
export async function signInWithGoogle(): Promise<void> {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: SITE.desktop.authReturn }
  })

  if (error || !data.url) redirect(`${SITE.routes.signIn}?error=google`)

  redirect(data.url as Route)
}
