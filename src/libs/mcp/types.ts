/** Cómo se identifica May-O ante un servidor MCP. */
export type ConnectionAuth = "none" | "bearer" | "header"

/** Una herramienta que ofrece un servidor MCP. */
export interface ConnectionTool {
  name: string
  description: string
  /** El servidor dice que solo lee (no pide permiso al usarla). */
  readOnly: boolean
}
