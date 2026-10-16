"use client"

import { useEffect, useState } from "react"
import { CliAuthorize } from "@/features/user"
import { approveCliSession } from "@/features/user/actions/cli-login"
import type { ActionResult } from "@/types/action-result"

/**
 * Google volvió (por May-O Server) con una sesión nueva en el fragmento:
 * se entrega a la terminal del código `?code=` y no se guarda aquí.
 */
export default function CliCallbackPage() {
  const [result, setResult] = useState<ActionResult | null>(null)

  useEffect(() => {
    const values = new URLSearchParams(window.location.hash.slice(1))
    const userCode = new URLSearchParams(window.location.search).get("code")
    const accessToken = values.get("access_token")
    const refreshToken = values.get("refresh_token")
    const expiresAt = Number(values.get("expires_at"))
    // Que los tokens no queden en el historial del navegador.
    window.history.replaceState(null, "", window.location.pathname)

    const complete = userCode && accessToken && refreshToken && expiresAt
    void (
      complete
        ? approveCliSession({ userCode, accessToken, refreshToken, expiresAt })
        : Promise.resolve<ActionResult>({
            error: "No pudimos entrar con Google. Intenta de nuevo."
          })
    ).then(setResult)
  }, [])

  if (!result) return null
  return (
    <CliAuthorize
      key={result.message ?? result.error}
      request={null}
      result={result}
    />
  )
}
