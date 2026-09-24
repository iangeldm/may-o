/** Lo que devuelve una action a su formulario. */
export interface ActionResult {
  error?: string
  warning?: string
  message?: string
  info?: string
  /** Lo escrito, para rellenar el formulario tras un error (nunca la contraseña). */
  fields?: Record<string, string>
}
