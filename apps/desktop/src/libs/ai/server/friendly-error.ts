import "server-only"

/**
 * Se revisan en orden: los límites de OpenRouter van primero porque su texto
 * dice "credits".
 */
const CASES: { status?: number[]; text?: RegExp; message: string }[] = [
  {
    text: /free-models-per-day/i,
    message:
      "Llegaste al límite diario de modelos gratis de OpenRouter: 50 al día por cuenta (1000 si tienes 10 USD en créditos). Es por cuenta, no por clave: una clave nueva no lo reinicia. Vuelve a empezar a medianoche UTC."
  },
  {
    text: /free-models-per-min/i,
    message:
      "Demasiadas peticiones gratis en un minuto (OpenRouter permite 20). Espera un minuto y vuelve a intentarlo."
  },
  {
    text: /rate-limited upstream|resource.?exhausted|request limit|overloaded|capacity/i,
    message:
      "El proveedor de este modelo gratis está saturado ahora mismo. Prueba en unos minutos o elige otro modelo."
  },
  {
    status: [401, 403],
    text: /api key|unauthorized|user not found/i,
    message:
      "La clave del proveedor no es válida. Revísala en Configuración → Proveedores."
  },
  {
    status: [429],
    text: /rate.?limit/i,
    message:
      "El modelo alcanzó su límite de uso. Espera un momento o prueba otro."
  },
  {
    status: [402],
    text: /credits|insufficient|quota|billing/i,
    message:
      "Tu cuenta del proveedor no tiene saldo para este modelo. Elige uno gratuito o recarga créditos."
  },
  {
    status: [404],
    text: /no endpoints|not found/i,
    message: "Este modelo ya no está disponible. Elige otro."
  },
  {
    text: /ECONNREFUSED|fetch failed/i,
    message: "No se pudo conectar con el servidor local. ¿Está encendido?"
  }
]

/** El fallo de una herramienta, con un mensaje ya listo para la persona. */
export class ToolError extends Error {
  override name = "ToolError"
}

/** Si no es un caso conocido, muestra el motivo del proveedor. */
export function toFriendlyError(error: unknown): string {
  // Una herramienta que falla no es el modelo: su mensaje va tal cual.
  const cause = (error as { cause?: unknown } | null)?.cause
  for (const item of [error, cause]) {
    if ((item as Error | null)?.name === "ToolError") {
      return (item as Error).message
    }
  }

  // El modelo pidió una herramienta que no se le dio (p. ej. de un conector apagado).
  if ((error as Error | null)?.name === "AI_NoSuchToolError") {
    const name = (error as { toolName?: string }).toolName ?? "una herramienta"
    return `La IA intentó usar «${name}», que no está disponible en esta respuesta. Revisa que su conector esté encendido en el "+" y vuelve a intentarlo.`
  }

  const details = (error ?? {}) as {
    message?: string
    statusCode?: number
    responseBody?: string
  }
  const message = details.message ?? String(error)
  const text = `${message} ${details.responseBody ?? ""}`

  for (const item of CASES) {
    const statusMatches =
      details.statusCode !== undefined &&
      (item.status ?? []).includes(details.statusCode)
    if (statusMatches || item.text?.test(text)) return item.message
  }

  return `El modelo no pudo responder: ${shortDetail(message)}`
}

/** El motivo del proveedor en una línea corta. */
function shortDetail(message: string): string {
  const line = message.replace(/\s+/g, " ").trim()
  if (!line) return "sin detalle"
  return line.length > 160 ? `${line.slice(0, 157)}…` : line
}
