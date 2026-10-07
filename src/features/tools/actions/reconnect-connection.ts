"use server"

import { SITE } from "@/config/site"
import { startOAuth } from "@/libs/mcp/oauth"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/**
 * Vuelve a iniciar sesión en una conexión OAuth. Devuelve `redirect` con la
 * página del servicio.
 */
export async function reconnectConnection(
  connectionId: string
): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { data: connection } = await supabase
    .from("mcp_connections")
    .select("name, url, auth_type, catalog_id")
    .eq("id", connectionId)
    .eq("user_id", user.id)
    .maybeSingle()
  if (!connection || connection.auth_type !== "oauth") {
    return { error: "Esa conexión no usa inicio de sesión." }
  }

  try {
    const url = await startOAuth({
      id: connectionId,
      url: connection.url,
      catalogId: connection.catalog_id
    })
    if (url) return { redirect: url.toString() }
    return { message: `${connection.name} ya tiene una sesión activa.` }
  } catch {
    return {
      error: `${connection.name} no dejó iniciar sesión desde ${SITE.brand.name}. Intenta más tarde.`
    }
  }
}
