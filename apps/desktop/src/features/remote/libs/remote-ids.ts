/** Un id de conversación de `mayo serve` (UUID); evita armar rutas raras. */
export function isRemoteId(id: unknown): id is string {
  return typeof id === "string" && /^[a-z0-9-]{1,64}$/i.test(id)
}
