/*
 * Un error dicho en voz alta: una frase corta, nunca el texto del proveedor ni
 * de la herramienta (eso queda escrito en el HUD y en «Mayo · voz").
 * Se reconoce por los mensajes de `toFriendlyError` y de `getModelCredential`.
 */
const CASES: [RegExp, string][] = [
  [/sube el límite|límite de gasto/i, "Llegaste a tu límite de gasto del mes."],
  [
    /límite diario|free-models-per-day/i,
    "Se acabó el límite diario de modelos gratis."
  ],
  [
    /en un minuto|per-min/i,
    "Le pedí demasiado al modelo en poco tiempo. Espera un minuto."
  ],
  [
    /saturado|overloaded|capacity/i,
    "El modelo está saturado. Prueba en un rato."
  ],
  [
    /clave|api key|unauthorized/i,
    "Falta o no sirve la clave del proveedor. Revísala en Configuración."
  ],
  [
    /límite de uso|rate.?limit|429/i,
    "El modelo llegó a su límite de uso. Prueba en un momento."
  ],
  [/saldo|créditos|credits|quota|billing/i, "No hay saldo para este modelo."],
  [
    /ya no está disponible|no endpoints|not found/i,
    "Ese modelo ya no está disponible. Elige otro en Configuración."
  ],
  [
    /intentó usar|no está disponible en esta respuesta/i,
    "Intenté usar una herramienta que no tengo encendida."
  ],
  [
    /conectar|ECONNREFUSED|fetch failed|network|failed to fetch/i,
    "No pude conectarme. Revisa la conexión."
  ],
  [/timeout|tardó demasiado|aborted/i, "Tardó demasiado y lo detuve."]
]

// Fallos del modelo que otro modelo podría no tener (no la clave ni el saldo).
const RETRYABLE =
  /saturado|overloaded|capacity|límite de uso|rate.?limit|429|en un minuto|límite diario|ya no está disponible|no pudo responder|5\d\d/i

/** ¿Vale la pena probar con otro modelo? */
export function isRetryable(message: string): boolean {
  return RETRYABLE.test(message) && !/clave|saldo|gasto/i.test(message)
}

export function spokenError(message: string): string {
  const found = CASES.find(([pattern]) => pattern.test(message))
  return found
    ? found[1]
    : "Algo falló al responder. El detalle está en pantalla."
}
