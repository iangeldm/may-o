// Copiado de may-o/src/features/battle-ai/libs/answer-warning.ts (scripts/sync-shared.mjs). No editar aquí.
const FENCE = "```"

/**
 * Avisa si la respuesta llegó al límite de tokens o dejó un bloque de código
 * sin cerrar.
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
