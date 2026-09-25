"use server"

import { getSession } from "@/libs/supabase/session"
import type {
  ApprovalMode,
  Connection,
  ConnectionAuth,
  ConnectionTool
} from "../types"

/** Las conexiones MCP del usuario, sin sus claves (solo los últimos 4). */
export async function getConnections(): Promise<Connection[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("mcp_connections")
    .select(
      "id, name, url, auth_type, header_name, secret, enabled, approval, tools, last_error, checked_at, plugin_id, catalog_id, mcp_oauth(tokens)"
    )
    .eq("user_id", user.id)
    .order("created_at")

  return (data ?? []).map((row) => {
    // Solo se mira si hay tokens; nunca salen del servidor.
    const oauth = Array.isArray(row.mcp_oauth)
      ? row.mcp_oauth[0]
      : row.mcp_oauth
    return {
      id: row.id,
      name: row.name,
      url: row.url,
      authType: row.auth_type as ConnectionAuth,
      headerName: row.header_name,
      secretHint: row.secret ? `…${row.secret.slice(-4)}` : null,
      enabled: row.enabled,
      approval: row.approval as ApprovalMode,
      tools: ((row.tools ?? []) as unknown as ConnectionTool[]).map((tool) => ({
        name: tool.name,
        description: tool.description,
        readOnly: tool.readOnly
      })),
      lastError: row.last_error,
      checkedAt: row.checked_at,
      fromPlugin: row.plugin_id !== null,
      catalogId: row.catalog_id,
      needsLogin: row.auth_type === "oauth" && !oauth?.tokens
    }
  })
}
