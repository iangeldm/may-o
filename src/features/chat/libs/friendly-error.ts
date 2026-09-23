import "server-only"

/**
 * Errores de los proveedores en un mensaje entendible. Lee el código HTTP
 * (`statusCode`) y el texto del error y de la respuesta (`responseBody`).
 * Los límites de OpenRouter van primero: su texto menciona "credits" y se
 * confundiría con la falta de saldo. Si no se reconoce, se muestra el motivo
 * que dio el proveedor (sin él no hay forma de saber qué pasó).
 */
export function toFriendlyError(error: unknown): string {
  const details = error as {
    message?: string
    statusCode?: number
    responseBody?: string
  } | null
  const status = details?.statusCode
  const text = `${details?.message ?? String(error)} ${details?.responseBody ?? ""}`

  if (/free-models-per-day/i.test(text)) {
    return "Llegaste al límite diario de modelos gratis de OpenRouter: 50 al día por cuenta (1000 si tienes 10 USD en créditos). Es por cuenta, no por clave: una clave nueva no lo reinicia. Vuelve a empezar a medianoche UTC."
  }
  if (/free-models-per-min/i.test(text)) {
    return "Demasiadas peticiones gratis en un minuto (OpenRouter permite 20). Espera un minuto y vuelve a intentarlo."
  }
  if (
    /rate-limited upstream|resource.?exhausted|request limit|overloaded|capacity/i.test(
      text
    )
  ) {
    return "El proveedor de este modelo gratis está saturado ahora mismo. Prueba en unos minutos o elige otro modelo."
  }
  if (
    status === 401 ||
    status === 403 ||
    /api key|unauthorized|user not found/i.test(text)
  ) {
    return "La clave del proveedor no es válida. Revísala en Configuración → Proveedores."
  }
  if (status === 429 || /rate.?limit/i.test(text)) {
    return "El modelo alcanzó su límite de uso. Espera un momento o prueba otro."
  }
  if (status === 402 || /credits|insufficient|quota|billing/i.test(text)) {
    return "Tu cuenta del proveedor no tiene saldo para este modelo. Elige uno gratuito o recarga créditos."
  }
  if (status === 404 || /no endpoints|not found/i.test(text)) {
    return "Este modelo ya no está disponible. Elige otro."
  }
  if (/ECONNREFUSED|fetch failed/i.test(text)) {
    return "No se pudo conectar con el servidor local. ¿Está encendido?"
  }
  return `El modelo no pudo responder: ${shortDetail(details?.message ?? String(error))}`
}

/** El motivo del proveedor en una línea corta. */
function shortDetail(message: string): string {
  const line = message.replace(/\s+/g, " ").trim()
  return line.length > 160 ? `${line.slice(0, 157)}…` : line || "sin detalle"
}
