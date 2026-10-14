import type { ConnectionTarget, StoredTool } from "@/libs/mcp/mcp-client"
import type { OAuthRow, OAuthStore } from "@/libs/mcp/oauth"
import type { ConnectionAuth } from "@/libs/mcp/types"
import type { ToolConnection } from "@/libs/tools/mcp-tools"
import type { ApprovalMode } from "@/libs/tools/tool-names"
import type { RequestAuth } from "@/types/auth"
import type { Json } from "@/types/database.types"

/** Las columnas que se escriben de una conexión. */
export interface ConnectionRow {
  name?: string
  url?: string
  auth_type?: string
  header_name?: string | null
  secret?: string
  catalog_id?: string | null
  plugin_id?: string | null
  enabled?: boolean
  approval?: string
  tools?: Json
  last_error?: string | null
  checked_at?: string
  updated_at?: string
}

/*
 * Las conexiones MCP (`mcp_connections`) de quien llama y su inicio de sesión
 * (`mcp_oauth`). La clave (`secret`) y los tokens nunca salen en una
 * respuesta.
 */
export class McpConnectionModel {
  /** Para la lista de Conectores: sin claves (solo los últimos 4). */
  static async list(auth: RequestAuth) {
    const { data } = await auth.supabase
      .from("mcp_connections")
      .select(
        "id, name, url, auth_type, header_name, secret, enabled, approval, tools, last_error, checked_at, plugin_id, catalog_id, mcp_oauth(tokens)"
      )
      .eq("user_id", auth.user.id)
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
        tools: ((row.tools ?? []) as unknown as StoredTool[]).map((tool) => ({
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

  /** Las activas con sus herramientas guardadas (para el chat). */
  static async listEnabled(auth: RequestAuth): Promise<ToolConnection[]> {
    const { data } = await auth.supabase
      .from("mcp_connections")
      .select(
        "id, name, url, auth_type, header_name, secret, catalog_id, tools, approval"
      )
      .eq("user_id", auth.user.id)
      .eq("enabled", true)

    return (data ?? []).map((row) => ({
      id: row.id,
      catalogId: row.catalog_id,
      name: row.name,
      url: row.url,
      authType: row.auth_type as ConnectionAuth,
      headerName: row.header_name,
      secret: row.secret,
      tools: (row.tools ?? []) as unknown as StoredTool[],
      approval: row.approval as ApprovalMode
    }))
  }

  /** Lo necesario para conectarse; `null` si no existe. */
  static async findTarget(
    auth: RequestAuth,
    id: string
  ): Promise<ConnectionTarget | null> {
    const { data } = await auth.supabase
      .from("mcp_connections")
      .select("name, url, auth_type, header_name, secret, catalog_id")
      .eq("id", id)
      .eq("user_id", auth.user.id)
      .maybeSingle()
    if (!data) return null

    return {
      id,
      catalogId: data.catalog_id,
      name: data.name,
      url: data.url,
      authType: data.auth_type as ConnectionAuth,
      headerName: data.header_name,
      secret: data.secret
    }
  }

  /** La de un conector del catálogo, si ya existe. */
  static async findByCatalog(
    auth: RequestAuth,
    catalogId: string
  ): Promise<string | null> {
    const { data } = await auth.supabase
      .from("mcp_connections")
      .select("id")
      .eq("user_id", auth.user.id)
      .eq("catalog_id", catalogId)
      .maybeSingle()
    return data?.id ?? null
  }

  static async count(auth: RequestAuth): Promise<number> {
    const { count } = await auth.supabase
      .from("mcp_connections")
      .select("id", { count: "exact", head: true })
      .eq("user_id", auth.user.id)
    return count ?? 0
  }

  /** El id de la conexión nueva, o `null` si falló. */
  static async insert(
    auth: RequestAuth,
    row: ConnectionRow
  ): Promise<string | null> {
    const { data, error } = await auth.supabase
      .from("mcp_connections")
      .insert({ name: "", url: "", ...row })
      .select("id")
      .single()
    return error ? null : data.id
  }

  /** Las de una extensión instalada; lanza si falló. */
  static async insertMany(
    auth: RequestAuth,
    rows: ConnectionRow[]
  ): Promise<string[]> {
    if (rows.length === 0) return []
    const { data, error } = await auth.supabase
      .from("mcp_connections")
      .insert(rows.map((row) => ({ name: "", url: "", ...row })))
      .select("id")
    if (error) throw error
    return data.map((row) => row.id)
  }

  static async update(
    auth: RequestAuth,
    id: string,
    row: ConnectionRow
  ): Promise<boolean> {
    const { error } = await auth.supabase
      .from("mcp_connections")
      .update(row)
      .eq("id", id)
      .eq("user_id", auth.user.id)
    return !error
  }

  static async delete(auth: RequestAuth, id: string): Promise<boolean> {
    const { error } = await auth.supabase
      .from("mcp_connections")
      .delete()
      .eq("id", id)
      .eq("user_id", auth.user.id)
    return !error
  }

  /** Las claves guardadas de una extensión, por nombre de servidor. */
  static async secretsForPlugin(
    auth: RequestAuth,
    pluginId: string
  ): Promise<Record<string, string>> {
    const { data } = await auth.supabase
      .from("mcp_connections")
      .select("name, secret")
      .eq("user_id", auth.user.id)
      .eq("plugin_id", pluginId)
    return Object.fromEntries((data ?? []).map((row) => [row.name, row.secret]))
  }

  static async deleteForPlugin(
    auth: RequestAuth,
    pluginId: string
  ): Promise<boolean> {
    const { error } = await auth.supabase
      .from("mcp_connections")
      .delete()
      .eq("user_id", auth.user.id)
      .eq("plugin_id", pluginId)
    return !error
  }

  /** La conexión que estaba iniciando sesión con ese `state` (y es de quien llama). */
  static async findByOAuthState(auth: RequestAuth, state: string) {
    const { data } = await auth.supabase
      .from("mcp_oauth")
      .select("connection_id, mcp_connections(name, url, catalog_id)")
      .eq("state", state)
      .maybeSingle()
    const connection = data?.mcp_connections
    if (!data || !connection) return null

    return {
      id: data.connection_id,
      name: connection.name,
      url: connection.url,
      catalogId: connection.catalog_id
    }
  }

  /** Leer y guardar el inicio de sesión (OAuth) de las conexiones. */
  static oauthStore(auth: RequestAuth): OAuthStore {
    return {
      load: async (connectionId) => {
        const { data } = await auth.supabase
          .from("mcp_oauth")
          .select("client_information, tokens, code_verifier, state")
          .eq("connection_id", connectionId)
          .maybeSingle()
        return data as OAuthRow | null
      },
      save: async (connectionId, changes) => {
        await auth.supabase.from("mcp_oauth").upsert({
          connection_id: connectionId,
          ...changes,
          updated_at: new Date().toISOString()
        })
      }
    }
  }
}
