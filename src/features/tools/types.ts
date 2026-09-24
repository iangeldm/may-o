import type { ConnectionAuth, ConnectionTool } from "@/libs/mcp/types"

export type { ConnectionAuth, ConnectionTool }

/**
 * Cuándo pide permiso una conexión: siempre, solo si la herramienta puede
 * cambiar algo (por defecto) o nunca (un servidor de confianza).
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
  /** Nombre del header cuando `authType` es "header". */
  headerName: string | null
  /** "…a1b2" o `null` si no tiene clave. */
  secretHint: string | null
  enabled: boolean
  /** Cuándo pide permiso antes de usar sus herramientas. */
  approval: ApprovalMode
  /** Lo que ofreció la última vez que se probó. */
  tools: ConnectionTool[]
  lastError: string | null
  checkedAt: string | null
  /** La instaló un plugin del marketplace. */
  fromPlugin: boolean
}
