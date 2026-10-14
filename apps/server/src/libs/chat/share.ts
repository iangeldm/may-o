import { getToolOrDynamicToolName, isToolUIPart } from "ai"
import type { ChatMessage } from "@/types/chat"

/* Copia de may-o-desktop/src/features/chat/libs/share.ts. */

// Lo que se ve en un chat compartido: el texto, el razonamiento y las fuentes.
const SHAREABLE = new Set(["text", "reasoning", "source-url", "step-start"])

/**
 * Las partes que se pueden mostrar a cualquiera. Fuera quedan los adjuntos
 * (son privados) y lo que devolvieron las herramientas y conectores (pueden
 * traer datos de tus cuentas); los artefactos sí se comparten.
 */
export function shareableParts(
  parts: ChatMessage["parts"]
): ChatMessage["parts"] {
  return parts.filter(
    (part) =>
      SHAREABLE.has(part.type) ||
      (isToolUIPart(part) && getToolOrDynamicToolName(part) === "artifact")
  )
}
