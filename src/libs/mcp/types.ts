export type ConnectionAuth = "none" | "bearer" | "header" | "oauth"

export interface ConnectionTool {
  name: string
  description: string
  /** El servidor dice que solo lee (no pide permiso al usarla). */
  readOnly: boolean
}
