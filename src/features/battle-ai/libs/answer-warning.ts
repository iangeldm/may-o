const FENCE = "```"

/**
 * Avisa si una respuesta terminada puede estar incompleta: el modelo llegó a
 * su límite de tokens o dejó un bloque de código sin cerrar. `null` si se ve
 * completa.
 */
export function answerWarning(
  text: string,
  finishReason: string | undefined
): string | null {
  if (finishReason === "length") {
    return "Llegó al límite de tokens del modelo: la respuesta puede estar incompleta."
  }
  if (text.split(FENCE).length % 2 === 0) {
    return "Un bloque de código quedó sin cerrar: la respuesta parece incompleta."
  }
  return null
}
