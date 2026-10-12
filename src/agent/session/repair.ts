// Idea de opencode (MIT, © 2025 opencode): packages/opencode/src/session/llm.ts
import {
  NoSuchToolError,
  type ToolCallRepairFunction,
  type ToolSet,
  tool
} from "ai"
import { z } from "zod"

/*
 * Una llamada mal hecha no tumba la respuesta:
 *
 *   1. Si el nombre solo difiere en mayúsculas, se corrige.
 *   2. `artifact` con argumentos ilegibles (cortados) cuenta como vacía y el
 *      modelo reintenta.
 *   3. Si no, la llamada va a la herramienta `invalid`, que le devuelve al
 *      modelo qué estuvo mal para que lo intente bien.
 */

export const INVALID_TOOL = "invalid"

/** La herramienta que recibe las llamadas que no se pudieron reparar. */
export function invalidTool(): ToolSet {
  return {
    [INVALID_TOOL]: tool({
      description:
        "No la llames tú: recibe las llamadas a herramientas mal hechas y explica el error.",
      inputSchema: z.object({
        tool: z.string(),
        error: z.string()
      }),
      execute: async ({ tool: name, error }) => ({
        error: `La llamada a «${name}» no era válida: ${error}. Corrige los argumentos (revisa el esquema) y vuelve a llamarla, o usa otra herramienta.`
      })
    })
  }
}

export const repairToolCall: ToolCallRepairFunction<ToolSet> = async ({
  toolCall,
  tools,
  error
}) => {
  const names = Object.keys(tools)
  const lower = toolCall.toolName.toLowerCase()
  const sameName = names.find((name) => name.toLowerCase() === lower)
  if (sameName && sameName !== toolCall.toolName) {
    return { ...toolCall, toolName: sameName }
  }
  if (toolCall.toolName === "artifact") return { ...toolCall, input: "{}" }
  if (!names.includes(INVALID_TOOL)) return null

  const message = NoSuchToolError.isInstance(error)
    ? `no existe. Las disponibles son: ${names.filter((name) => name !== INVALID_TOOL).join(", ")}`
    : shorten(error.message)
  return {
    ...toolCall,
    toolName: INVALID_TOOL,
    input: JSON.stringify({ tool: toolCall.toolName, error: message })
  }
}

function shorten(text: string) {
  return text.replace(/\s+/g, " ").slice(0, 600)
}
