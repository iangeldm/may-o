import {
  type MCPClient,
  type OAuthClientProvider,
  createMCPClient
} from "@ai-sdk/mcp"
import { SITE } from "@/config/site"
import { guardedFetch } from "@/libs/net/network-guard"
import type { ConnectionAuth, ConnectionTool } from "./types"

/* Copia de may-o-desktop/src/libs/mcp/mcp-client.ts. */

/** Lo que hace falta para hablar con un servidor MCP. */
export interface ConnectionTarget {
  id: string
  name: string
  url: string
  authType: ConnectionAuth
  headerName: string | null
  secret: string
  catalogId: string | null
}

/**
 * HTTP y, si no responde, SSE. Todo pasa por la guarda de red. Hay que cerrarla
 * (`close`). Con OAuth, `authProvider` da los tokens (ver `oauth.ts`).
 */
export async function openConnection(
  target: ConnectionTarget,
  authProvider?: OAuthClientProvider
): Promise<MCPClient> {
  const base = {
    url: target.url,
    headers: authHeaders(target),
    ...(target.authType === "oauth" && authProvider ? { authProvider } : {}),
    fetch: guardedFetch,
    redirect: "error" as const
  }
  const options = {
    clientName: SITE.brand.name,
    initializationOptions: { timeout: SITE.ai.mcpTimeoutMs }
  }

  try {
    return await createMCPClient({
      ...options,
      transport: { ...base, type: "http" }
    })
  } catch (httpError) {
    try {
      return await createMCPClient({
        ...options,
        transport: { ...base, type: "sse" }
      })
    } catch {
      throw httpError
    }
  }
}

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

/** Un error de conexión en palabras de la persona. */
export function connectionError(error: unknown): string {
  const message = error instanceof Error ? error.message : ""
  if (/401|403|unauthori[sz]ed|forbidden/i.test(message)) {
    return "El servidor no aceptó la sesión o la clave. Vuelve a conectar."
  }
  if (/timeout|timed out|aborted/i.test(message)) {
    return "El servidor tardó demasiado en responder."
  }
  if (/redirect/i.test(message)) {
    return "El servidor redirige a otra dirección; usa la dirección final."
  }
  if (/públicos|servidor|dirección|https/i.test(message)) return message
  return "No pudimos conectar con el servidor MCP. Revisa la dirección."
}

function authHeaders(target: ConnectionTarget): Record<string, string> {
  if (!target.secret) return {}
  if (target.authType === "bearer") {
    return { Authorization: `Bearer ${target.secret}` }
  }
  if (target.authType === "header" && target.headerName) {
    return { [target.headerName]: target.secret }
  }
  return {}
}
