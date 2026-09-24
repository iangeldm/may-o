import { type MCPClient, createMCPClient } from "@ai-sdk/mcp"
import "server-only"
import { SITE } from "@/config/site"
import { guardedFetch } from "@/libs/mcp/network-guard"
import type { ConnectionAuth, ConnectionTool } from "./types"

/** Lo que hace falta para hablar con un servidor MCP. */
export interface ConnectionTarget {
  name: string
  url: string
  authType: ConnectionAuth
  headerName: string | null
  secret: string
}

/**
 * Abre una sesión con un servidor MCP remoto: primero por HTTP (el
 * transporte actual) y, si no responde así, por SSE (el anterior). Todas las
 * peticiones pasan por la guarda de red. Hay que cerrarla (`close`).
 */
export async function openConnection(
  target: ConnectionTarget
): Promise<MCPClient> {
  const base = {
    url: target.url,
    headers: authHeaders(target),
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
 * Una herramienta como se guarda en la conexión: lo que se muestra más su
 * esquema de entrada (JSON Schema), para ofrecerla al modelo sin tener que
 * conectarse en cada mensaje.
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
    return "El servidor rechazó la clave. Revísala."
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
