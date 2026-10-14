import { type JSONSchema7, type ToolSet, dynamicTool, jsonSchema } from "ai"
import "server-only"
import { SITE } from "@/config/site"
import { ToolError } from "@/libs/ai/server/friendly-error"
import { api } from "@/libs/api/server"
import { type LocalServer, readLocalServers } from "@/libs/mcp/local-servers"
import type { StoredTool } from "@/libs/mcp/mcp-client"
import { getLocalClient } from "@/libs/mcp/stdio-pool"
import type { ApprovalMode } from "../types"
import { requiresApproval, toolKey } from "./tool-names"

/** Una conexión remota con lo guardado de sus herramientas (sin su clave). */
interface RemoteConnection {
  id: string
  name: string
  approval: ApprovalMode
  tools: StoredTool[]
}

/**
 * Armadas con lo guardado al probarlas: el mensaje no espera a ningún servidor.
 * Las remotas las usa May-O Server (tiene sus claves y su inicio de sesión);
 * las locales (stdio) corren en este equipo.
 */
export async function loadMcpTools(allowed: Set<string>): Promise<ToolSet> {
  const connections = await api
    .get<RemoteConnection[]>("/connections/tools")
    .catch(() => [])

  const tools: ToolSet = {}
  for (const connection of connections) {
    for (const stored of connection.tools) {
      const key = toolKey(connection.name, stored.name)
      const approval = requiresApproval({
        mode: connection.approval,
        readOnly: stored.readOnly,
        allowed: allowed.has(key)
      })
      tools[key] = remoteTool(connection.id, stored, approval)
    }
  }
  // Los servidores locales del escritorio (stdio), con su propio prefijo.
  for (const server of readLocalServers()) {
    if (!server.enabled) continue
    for (const stored of server.tools) {
      const key = toolKey(localConnectionName(server.name), stored.name)
      const approval = requiresApproval({
        mode: server.approval,
        readOnly: stored.readOnly,
        allowed: allowed.has(key)
      })
      tools[key] = localTool(server, stored, approval)
    }
  }
  return tools
}

/** "Archivos" → "local Archivos" (su prefijo no choca con uno remoto). */
function localConnectionName(name: string) {
  return `local ${name}`
}

function localTool(server: LocalServer, stored: StoredTool, approval: boolean) {
  return dynamicTool({
    description: stored.description || stored.name,
    inputSchema: jsonSchema(
      (stored.inputSchema ?? { type: "object" }) as JSONSchema7
    ),
    needsApproval: approval,
    execute: async (input) => {
      try {
        const client = await getLocalClient(server)
        const result = await client.callTool({
          name: stored.name,
          arguments: (input ?? {}) as Record<string, unknown>,
          options: { timeout: SITE.ai.mcpToolTimeoutMs }
        })
        return summarize(result)
      } catch (error) {
        throw new ToolError(toolFailure(server.name, error))
      }
    }
  })
}

function remoteTool(
  connectionId: string,
  stored: StoredTool,
  approval: boolean
) {
  return dynamicTool({
    description: stored.description || stored.name,
    inputSchema: jsonSchema(
      (stored.inputSchema ?? { type: "object" }) as JSONSchema7
    ),
    needsApproval: approval,
    execute: async (input) =>
      api
        .post(`/connections/${connectionId}/call`, {
          tool: stored.name,
          input
        })
        .catch((error: Error) => {
          throw new ToolError(error.message)
        })
  })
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

/** Por nombre: "remember" o "<conexión>__<herramienta>". */
export async function loadAllowedTools(): Promise<Set<string>> {
  const permissions = await api
    .get<{ tool: string }[]>("/tool-permissions")
    .catch(() => [])
  return new Set(permissions.map((row) => row.tool))
}
