import "server-only"

/** Errores de los proveedores en un mensaje entendible (por `statusCode` o texto). */
export function toFriendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  const status = (error as { statusCode?: number } | null)?.statusCode

  if (
    status === 401 ||
    status === 403 ||
    /api key|unauthorized|user not found/i.test(message)
  ) {
    return "La clave del proveedor no es válida. Revísala en Configuración → Proveedores."
  }
  if (status === 402 || /credits|insufficient|quota|billing/i.test(message)) {
    return "Tu cuenta del proveedor no tiene saldo para este modelo. Elige uno gratuito o recarga créditos."
  }
  if (status === 429 || /rate.?limit/i.test(message)) {
    return "El modelo alcanzó su límite de uso. Espera un momento o prueba otro."
  }
  if (status === 404 || /no endpoints|not found/i.test(message)) {
    return "Este modelo ya no está disponible. Elige otro."
  }
  if (/ECONNREFUSED|fetch failed/i.test(message)) {
    return "No se pudo conectar con el servidor local. ¿Está encendido?"
  }
  return "El modelo no pudo responder. Intenta de nuevo o cambia de modelo."
}
