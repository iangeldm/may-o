import type { ConnectionAuth, ConnectionTool } from "@/libs/mcp/types"

export type { ConnectionAuth, ConnectionTool }

/**
 * "writes" (por defecto) pide permiso solo si la herramienta puede cambiar
 * algo.
 */
export type ApprovalMode = "always" | "writes" | "never"

/** Una herramienta que la persona permitió "siempre" desde el chat. */
export interface ToolPermission {
  /** "remember" o "<conexión>__<herramienta>". */
  tool: string
  createdAt: string
}

/** Una conexión MCP, sin su clave (solo sus últimos 4 caracteres). */
export interface Connection {
  id: string
  name: string
  url: string
  authType: ConnectionAuth
  headerName: string | null
  /** "…a1b2" o `null` si no tiene clave. */
  secretHint: string | null
  enabled: boolean
  approval: ApprovalMode
  /** Lo que ofreció la última vez que se probó. */
  tools: ConnectionTool[]
  lastError: string | null
  checkedAt: string | null
  fromPlugin: boolean
  catalogId: string | null
  /** Usa inicio de sesión (OAuth) y todavía no hay sesión válida. */
  needsLogin: boolean
}

/** Un servidor MCP local (stdio) de May-O Desktop, como lo ve la interfaz. */
export interface LocalServerSummary {
  id: string
  name: string
  command: string
  args: string[]
  enabled: boolean
  approval: ApprovalMode
  /** Los nombres de sus herramientas (las de la última vez que arrancó). */
  tools: string[]
}
