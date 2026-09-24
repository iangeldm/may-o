import "server-only"
import {
  connectionError,
  describeTools,
  openConnection
} from "@/libs/mcp/mcp-client"
import type { Json } from "@/libs/supabase/database.types"
import { createClient } from "@/libs/supabase/server"
import type { ConnectionAuth } from "./types"

/**
 * Prueba una conexión guardada: se conecta, pide sus herramientas y guarda
 * el resultado (herramientas o el error). Devuelve cuántas encontró o el
 * error en español.
 */
export async function checkConnection(
  connectionId: string
): Promise<{ count: number } | { error: string }> {
  const supabase = await createClient()
  const { data: connection } = await supabase
    .from("mcp_connections")
    .select("name, url, auth_type, header_name, secret")
    .eq("id", connectionId)
    .maybeSingle()
  if (!connection) return { error: "Esa conexión ya no existe." }

  let result: { count: number } | { error: string }
  let update: { tools?: Json; last_error: string | null }

  try {
    const client = await openConnection({
      name: connection.name,
      url: connection.url,
      authType: connection.auth_type as ConnectionAuth,
      headerName: connection.header_name,
      secret: connection.secret
    })
    try {
      const tools = await describeTools(client)
      result = { count: tools.length }
      update = { tools: tools as unknown as Json, last_error: null }
    } finally {
      await client.close()
    }
  } catch (error) {
    const message = connectionError(error)
    result = { error: message }
    update = { last_error: message }
  }

  await supabase
    .from("mcp_connections")
    .update({ ...update, checked_at: new Date().toISOString() })
    .eq("id", connectionId)

  return result
}
