"use server"

import type { Route } from "next"
import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { readApiUrl } from "@/libs/api/create-api"

/**
 * Escritorio: Google se abre en el navegador del sistema (electron/main.ts
 * manda allá `/api/auth/google`) y vuelve a `mayo://auth/callback` con la
 * sesión, que la ventana guarda en `/auth/callback`.
 * `as Route`: la URL es externa y `typedRoutes` solo conoce las nuestras.
 */
export async function signInWithGoogle(): Promise<void> {
  const returnTo = encodeURIComponent(SITE.desktop.authReturn)
  redirect(`${readApiUrl()}/api/auth/google?returnTo=${returnTo}` as Route)
}
