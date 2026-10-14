"use server"

import type { Route } from "next"
import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { readApiUrl } from "@/libs/api/create-api"

/**
 * Google va y vuelve por May-O Server, que regresa a `/auth/callback` con la
 * sesión. `as Route`: la URL es externa y `typedRoutes` solo conoce las nuestras.
 */
export async function signInWithGoogle(): Promise<void> {
  const returnTo = encodeURIComponent(
    `${SITE.site.url}${SITE.routes.authCallback}`
  )
  redirect(`${readApiUrl()}/api/auth/google?returnTo=${returnTo}` as Route)
}
