import { NextResponse } from "next/server"
import { SITE } from "@/config/site"
import { api } from "@/libs/api/server"

/**
 * Vuelta del inicio de sesión de un conector: May-O Server recibe el código
 * del servicio y lo reenvía aquí; con la sesión de la persona (cookies) se
 * termina en el servidor y se vuelve a Conectores con el resultado.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const code = params.get("code")
  const state = params.get("state")

  const back = (result: Record<string, string>) => {
    const query = new URLSearchParams({
      kind: "connectors",
      scope: "mine",
      ...result
    })
    return NextResponse.redirect(
      new URL(`${SITE.routes.extensions}?${query}`, request.url)
    )
  }

  // 1. Lo que devolvió el servicio.
  if (params.get("error") || !code || !state) {
    return back({ oauth_error: "No se completó el inicio de sesión." })
  }

  // 2. Tokens y prueba en el servidor; de vuelta a Extensiones con el resultado.
  const outcome = await api
    .post<{ connected?: string; error?: string }>("/mcp/oauth/finish", {
      code,
      state
    })
    .catch((error: Error) => ({ connected: undefined, error: error.message }))
  if (outcome.connected) return back({ connected: outcome.connected })
  return back({
    oauth_error: outcome.error ?? "No se completó el inicio de sesión."
  })
}
