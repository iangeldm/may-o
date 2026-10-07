import { revalidatePath } from "next/cache"
import "server-only"
import { SITE } from "@/config/site"
import { getSession } from "@/libs/supabase/session"
import { checkConnection } from "./check-connection"
import { finishOAuth } from "./oauth"

export type OAuthOutcome =
  { connected: string } | { error: string } | { signIn: true }

/**
 * Termina el inicio de sesión de una conexión: busca cuál era por el `state`,
 * cambia el código por tokens y la prueba. Lo usan la vuelta de la web
 * (/api/mcp/oauth/callback) y la de la app (/api/mcp/oauth/finish).
 */
export async function completeOAuth(
  code: string,
  state: string
): Promise<OAuthOutcome> {
  const { supabase, user } = await getSession()
  if (!user) return { signIn: true }

  // El `state` identifica qué conexión estaba iniciando sesión (y es de esta persona).
  const { data } = await supabase
    .from("mcp_oauth")
    .select("connection_id, mcp_connections(name, url, catalog_id)")
    .eq("state", state)
    .maybeSingle()
  const connection = data?.mcp_connections
  if (!data || !connection) {
    return { error: "La sesión caducó. Vuelve a conectar." }
  }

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
    return {
      error: `${connection.name} no aceptó el inicio de sesión. Intenta de nuevo.`
    }
  }

  const check = await checkConnection(data.connection_id)
  revalidatePath(SITE.routes.extensions, "layout")

  if ("error" in check) return { error: `${connection.name}: ${check.error}` }
  return { connected: connection.name }
}
