/*
 * Un fallo de una herramienta (no del modelo): su mensaje llega tal cual a la
 * persona y al modelo. `toFriendlyError` lo reconoce por el nombre.
 */
export class ToolError extends Error {
  override name = "ToolError"
}
