import { NextResponse } from "next/server"
import { SITE } from "@/config/site"
import { appReturnOfState } from "@/libs/mcp/app-return"
import { completeOAuth } from "@/libs/mcp/complete-oauth"

/**
 * Vuelta del inicio de sesión de un servicio: código → tokens, prueba y vuelve
 * a Conectores. Si lo empezó la app, le pasa el código y ella lo termina.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const code = params.get("code")
  const state = params.get("state")

  // 1. Empezado en la app: este navegador no tiene su sesión; vuelve allá.
  const appReturn = state ? appReturnOfState(state) : null
  if (appReturn) {
    const target = new URL(appReturn)
    if (params.get("error") || !code) {
      target.searchParams.set("error", "No se completó el inicio de sesión.")
    } else {
      target.searchParams.set("code", code)
      target.searchParams.set("state", state ?? "")
    }
    return NextResponse.redirect(target)
  }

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

  // 2. Lo que devolvió el servicio.
  if (params.get("error") || !code || !state) {
    return back({ oauth_error: "No se completó el inicio de sesión." })
  }

  // 3. Tokens, prueba y de vuelta a Extensiones con el resultado.
  const outcome = await completeOAuth(code, state)
  if ("signIn" in outcome) {
    return NextResponse.redirect(new URL(SITE.routes.signIn, request.url))
  }
  if ("error" in outcome) return back({ oauth_error: outcome.error })
  return back({ connected: outcome.connected })
}
