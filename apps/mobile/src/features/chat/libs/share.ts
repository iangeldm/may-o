// Copiado de may-o/src/features/chat/libs/share.ts (scripts/sync-shared.mjs). No editar aquí.
import type { ChatMessage } from "../types"
import { isArtifactCall } from "./artifacts"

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
    (part) => SHAREABLE.has(part.type) || isArtifactCall(part)
  )
}
