"use client"

import { useEffect } from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { SITE } from "@/config/site"
import { finishSignIn } from "@/features/user/actions/finish-sign-in"

/**
 * Google volvió (por May-O Server) con la sesión en el fragmento de la
 * dirección: se guarda y se entra al chat.
 */
export default function AuthCallbackPage() {
  const router = useRouter()

  useEffect(() => {
    const values = new URLSearchParams(window.location.hash.slice(1))
    const accessToken = values.get("access_token")
    const refreshToken = values.get("refresh_token")
    const expiresAt = Number(values.get("expires_at"))
    const failed = `${SITE.routes.signIn}?error=google` as Route

    if (!accessToken || !refreshToken || !expiresAt) {
      router.replace(failed)
      return
    }
    void finishSignIn({ accessToken, refreshToken, expiresAt }).then((ok) =>
      router.replace(ok ? SITE.routes.chat : failed)
    )
  }, [router])

  return null
}
