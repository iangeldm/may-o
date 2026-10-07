// Copiado de may-o/src/types/action-result.ts (scripts/sync-shared.mjs). No editar aquí.
/** Lo que devuelve una action a su formulario. */
export interface ActionResult {
  error?: string
  warning?: string
  message?: string
  info?: string
  /** Lo escrito, para rellenar el formulario tras un error (nunca la contraseña). */
  fields?: Record<string, string>
  /** A dónde ir después (p. ej. el inicio de sesión de un servicio). */
  redirect?: string
}
