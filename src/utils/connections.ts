import type { MCPClient } from "@ai-sdk/mcp"
import type { ToolSet } from "ai"
import {
  type ConnectionTarget,
  connectionError,
  describeTools,
  openConnection
} from "@/libs/mcp/mcp-client"
import {
  type OAuthConnection,
  createOAuthProvider,
  startOAuth
} from "@/libs/mcp/oauth"
import { buildMcpTools } from "@/libs/tools/mcp-tools"
import { McpConnectionModel } from "@/models/mcp-connection.model"
import type { RequestAuth } from "@/types/auth"
import type { Json } from "@/types/database.types"

/*
 * Las conexiones MCP de quien llama: abrirlas (con su inicio de sesión si
 * usan OAuth), probarlas y ofrecer sus herramientas al chat. Las usan
 * Conectores, Extensiones (al instalar) y el chat.
 */

/** Abre una conexión (con su inicio de sesión si usa OAuth). Hay que cerrarla. */
export function openUserConnection(
  auth: RequestAuth,
  target: ConnectionTarget
): Promise<MCPClient> {
  const store = McpConnectionModel.oauthStore(auth)
  return openConnection(target, createOAuthProvider(target, store).provider)
}

/** La página donde la persona inicia sesión en el servicio, o `null` si ya tenía sesión. */
export function startConnectionOAuth(
  auth: RequestAuth,
  connection: OAuthConnection,
  appReturn: string | null
) {
  return startOAuth(connection, McpConnectionModel.oauthStore(auth), appReturn)
}

/** Se conecta, pide sus herramientas y guarda el resultado. */
export async function checkConnection(
  auth: RequestAuth,
  id: string
): Promise<{ count: number } | { error: string }> {
  const target = await McpConnectionModel.findTarget(auth, id)
  if (!target) return { error: "Esa conexión ya no existe." }

  let result: { count: number } | { error: string }
  let update: { tools?: Json; last_error: string | null }
  try {
    const client = await openUserConnection(auth, target)
    try {
      const tools = await describeTools(client)
      result = { count: tools.length }
      update = { tools: tools as unknown as Json, last_error: null }
    } finally {
      await client.close()
    }
  } catch (error) {
    const message = connectionError(error)
    result = { error: message }
    update = { last_error: message }
  }

  await McpConnectionModel.update(auth, id, {
    ...update,
    checked_at: new Date().toISOString()
  })
  return result
}

/** Las herramientas de las conexiones activas, para el chat. */
export async function connectorTools(
  auth: RequestAuth,
  allowed: Set<string>
): Promise<ToolSet> {
  const connections = await McpConnectionModel.listEnabled(auth)
  return buildMcpTools(connections, allowed, (target) =>
    openUserConnection(auth, target)
  )
}
