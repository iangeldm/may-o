"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { checkConnection } from "@/libs/mcp/check-connection"
import { startOAuth } from "@/libs/mcp/oauth"
import { availableConnectors } from "@/libs/mcp/oauth-clients"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

const { perUser } = SITE.limits.connections

/**
 * Con OAuth devuelve `redirect` (la página del servicio); sin clave conecta en
 * el acto. Reutiliza la conexión si ya existe.
 */
export async function connectCatalog(catalogId: string): Promise<ActionResult> {
  const connector = availableConnectors().find((item) => item.id === catalogId)
  if (!connector) return { error: "Ese conector no está disponible." }
  if (connector.auth === "bearer") {
    return { error: `${connector.name} se conecta con una clave.` }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  // 1. La conexión: la que ya existe para ese conector o una nueva.
  const { data: existing } = await supabase
    .from("mcp_connections")
    .select("id")
    .eq("user_id", user.id)
    .eq("catalog_id", connector.id)
    .maybeSingle()

  let id = existing?.id
  if (!id) {
    const { count } = await supabase
      .from("mcp_connections")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
    if ((count ?? 0) >= perUser) {
      return { error: `Puedes tener hasta ${perUser} conexiones.` }
    }

    const { data, error } = await supabase
      .from("mcp_connections")
      .insert({
        name: connector.name,
        url: connector.url,
        auth_type: connector.auth,
        catalog_id: connector.id,
        secret: ""
      })
      .select("id")
      .single()
    if (error) return { error: SAVE_ERROR }
    id = data.id
  }

  // 2. Con OAuth, a iniciar sesión (salvo que ya haya una sesión válida).
  if (connector.auth === "oauth") {
    try {
      const url = await startOAuth({
        id,
        url: connector.url,
        catalogId: connector.id
      })
      if (url) return { redirect: url.toString() }
    } catch {
      return {
        error: `${connector.name} no dejó iniciar sesión desde ${SITE.brand.name}. Intenta más tarde.`
      }
    }
  }

  // 3. Ya conectado: traer sus herramientas.
  const check = await checkConnection(id)
  revalidatePath(SITE.routes.extensions, "layout")
  if ("error" in check) return { warning: `${connector.name}: ${check.error}` }
  return { message: `${connector.name} quedó conectado.` }
}
