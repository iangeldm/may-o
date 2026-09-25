import { revalidatePath } from "next/cache"
import { NextResponse } from "next/server"
import { SITE } from "@/config/site"
import { checkConnection } from "@/libs/mcp/check-connection"
import { finishOAuth } from "@/libs/mcp/oauth"
import { getSession } from "@/libs/supabase/session"

/**
 * Vuelta del inicio de sesión de un servicio: código → tokens, prueba y vuelve
 * a Conectores.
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

  // 1. Lo que devolvió el servicio y la sesión.
  if (params.get("error") || !code || !state) {
    return back({ oauth_error: "No se completó el inicio de sesión." })
  }

  const { supabase, user } = await getSession()
  if (!user) {
    return NextResponse.redirect(new URL(SITE.routes.signIn, request.url))
  }

  // 2. El `state` identifica qué conexión estaba iniciando sesión (y es de esta persona).
  const { data } = await supabase
    .from("mcp_oauth")
    .select("connection_id, mcp_connections(name, url, catalog_id)")
    .eq("state", state)
    .maybeSingle()
  const connection = data?.mcp_connections
  if (!data || !connection) {
    return back({ oauth_error: "La sesión caducó. Vuelve a conectar." })
  }

  // 3. Cambiar el código por tokens.
  try {
    await finishOAuth(
      {
        id: data.connection_id,
        url: connection.url,
        catalogId: connection.catalog_id
      },
      code,
      state
    )
  } catch {
    return back({
      oauth_error: `${connection.name} no aceptó el inicio de sesión. Intenta de nuevo.`
    })
  }

  // 4. Probar la conexión y volver a Extensiones con el resultado.
  const check = await checkConnection(data.connection_id)
  revalidatePath(SITE.routes.extensions, "layout")

  if ("error" in check) {
    return back({ oauth_error: `${connection.name}: ${check.error}` })
  }
  return back({ connected: connection.name })
}
