import type { MCPClient } from "@ai-sdk/mcp"
import "server-only"
import { SITE } from "@/config/site"
import type { ConnectionTool } from "./types"

/*
 * Lo de MCP que queda en el escritorio: los servidores locales (stdio). Las
 * conexiones remotas (con sus claves e inicio de sesión) viven en May-O Server.
 */

/**
 * Con su JSON Schema, para ofrecerla al modelo sin conectarse en cada mensaje.
 */
export interface StoredTool extends ConnectionTool {
  inputSchema: Record<string, unknown>
}

/** Las herramientas que ofrece el servidor, para guardarlas. */
export async function describeTools(client: MCPClient): Promise<StoredTool[]> {
  const { tools } = await client.listTools({
    options: { timeout: SITE.ai.mcpTimeoutMs }
  })

  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description ?? "",
    readOnly: tool.annotations?.readOnlyHint === true,
    inputSchema: tool.inputSchema
  }))
}
