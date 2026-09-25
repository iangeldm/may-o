import { type JSONSchema7, type ToolSet, dynamicTool, jsonSchema } from "ai"
import "server-only"
import { SITE } from "@/config/site"
import {
  type ConnectionTarget,
  type StoredTool,
  openConnection
} from "@/libs/mcp/mcp-client"
import { createClient } from "@/libs/supabase/server"
import type { ApprovalMode, ConnectionAuth } from "../types"
import { requiresApproval, toolKey } from "./tool-names"

/**
 * Armadas con lo guardado al probarlas: el mensaje no espera a ningún servidor;
 * la conexión se abre solo al usar una.
 */
export async function loadMcpTools(allowed: Set<string>): Promise<ToolSet> {
  const supabase = await createClient()
  const { data: connections } = await supabase
    .from("mcp_connections")
    .select(
      "id, name, url, auth_type, header_name, secret, catalog_id, tools, approval"
    )
    .eq("enabled", true)

  const tools: ToolSet = {}
  for (const connection of connections ?? []) {
    const target: ConnectionTarget = {
      id: connection.id,
      catalogId: connection.catalog_id,
      name: connection.name,
      url: connection.url,
      authType: connection.auth_type as ConnectionAuth,
      headerName: connection.header_name,
      secret: connection.secret
    }
    for (const stored of connection.tools as unknown as StoredTool[]) {
      const key = toolKey(connection.name, stored.name)
      const approval = requiresApproval({
        mode: connection.approval as ApprovalMode,
        readOnly: stored.readOnly,
        allowed: allowed.has(key)
      })
      tools[key] = mcpTool(target, stored, approval)
    }
  }
  return tools
}

function mcpTool(
  target: ConnectionTarget,
  stored: StoredTool,
  approval: boolean
) {
  return dynamicTool({
    description: stored.description || stored.name,
    inputSchema: jsonSchema(
      (stored.inputSchema ?? { type: "object" }) as JSONSchema7
    ),
    needsApproval: approval,
    execute: async (input) => {
      const client = await openConnection(target)
      try {
        const result = await client.callTool({
          name: stored.name,
          arguments: (input ?? {}) as Record<string, unknown>,
          options: { timeout: SITE.ai.mcpTimeoutMs }
        })
        return summarize(result)
      } finally {
        await client.close()
      }
    }
  })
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
