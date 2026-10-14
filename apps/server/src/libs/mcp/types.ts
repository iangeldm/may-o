/* Copia de may-o-desktop/src/libs/mcp/types.ts. */

export type ConnectionAuth = "none" | "bearer" | "header" | "oauth"

/** El nombre de un header propio: letras, números y guiones (hasta 64). */
export const HEADER_NAME = /^[A-Za-z0-9-]{1,64}$/

/**
 * Con token o header propio, la conexión lleva una clave; con OAuth se inicia
 * sesión después, en Conectores.
 */
export function usesKey(auth: string): boolean {
  return auth === "bearer" || auth === "header"
}

export interface ConnectionTool {
  name: string
  description: string
  /** El servidor dice que solo lee (no pide permiso al usarla). */
  readOnly: boolean
}
