import type { MCPClient } from "@ai-sdk/mcp"
import { type JSONSchema7, type ToolSet, dynamicTool, jsonSchema } from "ai"
import { SITE } from "@/config/site"
import { ToolError } from "@/libs/ai/friendly-error"
import type { ConnectionTarget, StoredTool } from "@/libs/mcp/mcp-client"
import { type ApprovalMode, requiresApproval, toolKey } from "./tool-names"

/*
 * Copia de may-o-desktop/src/features/tools/libs/mcp-tools.ts. Las
 * herramientas de los conectores, armadas con lo guardado al probarlos: el
 * mensaje no espera a ningún servidor; la conexión se abre solo al usar una.
 */

/** Una conexión activa con lo guardado de sus herramientas. */
export interface ToolConnection extends ConnectionTarget {
  tools: StoredTool[]
  approval: ApprovalMode
}

/** `open` abre la conexión (con su OAuth si lo usa): lo da el util de conexiones. */
export function buildMcpTools(
  connections: ToolConnection[],
  allowed: Set<string>,
  open: (target: ConnectionTarget) => Promise<MCPClient>
): ToolSet {
  const tools: ToolSet = {}
  for (const connection of connections) {
    for (const stored of connection.tools) {
      const key = toolKey(connection.name, stored.name)
      const approval = requiresApproval({
        mode: connection.approval,
        readOnly: stored.readOnly,
        allowed: allowed.has(key)
      })
      tools[key] = mcpTool(connection, stored, approval, open)
    }
  }
  return tools
}

function mcpTool(
  target: ConnectionTarget,
  stored: StoredTool,
  approval: boolean,
  open: (target: ConnectionTarget) => Promise<MCPClient>
) {
  return dynamicTool({
    description: stored.description || stored.name,
    inputSchema: jsonSchema(
      (stored.inputSchema ?? { type: "object" }) as JSONSchema7
    ),
    needsApproval: approval,
    execute: async (input) =>
      runMcpTool(await open(target), target.name, stored.name, input)
  })
}

/**
 * Usa una herramienta de un servidor MCP (y cierra la conexión). Devuelve su
 * resultado reducido a texto; si falla, lanza `ToolError` con el motivo.
 */
export async function runMcpTool(
  client: MCPClient,
  connectionName: string,
  toolName: string,
  input: unknown
) {
  try {
    const result = await client.callTool({
      name: toolName,
      arguments: (input ?? {}) as Record<string, unknown>,
      options: { timeout: SITE.ai.mcpToolTimeoutMs }
    })
    return summarize(result)
  } catch (error) {
    throw new ToolError(toolFailure(connectionName, error))
  } finally {
    await client.close()
  }
}

/** Por qué falló una herramienta, en palabras de la persona. */
function toolFailure(connection: string, error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  if (/timed? ?out|timeout/i.test(message)) {
    return `${connection} tardó más de ${SITE.ai.mcpToolTimeoutMs / 1000} s en responder.`
  }
  const detail = message.replace(/\s+/g, " ").trim().slice(0, 160)
  return `${connection} no pudo completar la acción: ${detail || "sin detalle"}`
}

/** El resultado de un servidor MCP, reducido a texto para el modelo. */
function summarize(result: object) {
  const { content, isError, toolResult } = result as {
    content?: unknown
    isError?: boolean
    toolResult?: unknown
  }
  if (toolResult !== undefined) return { result: toolResult }
  const parts = Array.isArray(content) ? content : []
  const text = parts
    .map((part: { type?: string; text?: string }) =>
      part.type === "text" ? part.text : `[${part.type ?? "contenido"}]`
    )
    .join("\n")
    .slice(0, SITE.ai.readUrlChars)
  return isError ? { error: text || "La herramienta falló." } : { text }
}
