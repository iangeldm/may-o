"use server"

import type { Route } from "next"
import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { createClient } from "@/libs/supabase/server"

/**
 * Entra con Google: Supabase da la URL y, al volver, /auth/callback abre la sesión.
 * La URL es externa, por eso el `as Route` (`typedRoutes` solo conoce las nuestras).
 */
export async function signInWithGoogle(): Promise<void> {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${SITE.site.url}${SITE.routes.authCallback}` }
  })

  if (error || !data.url) redirect(`${SITE.routes.signIn}?error=google`)

  redirect(data.url as Route)
}
