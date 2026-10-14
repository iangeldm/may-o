import { type MCPClient, createMCPClient } from "@ai-sdk/mcp"
import { Experimental_StdioMCPTransport } from "@ai-sdk/mcp/mcp-stdio"
import "server-only"
import { SITE } from "@/config/site"
import type { LocalServer } from "./local-servers"

/*
 * Los servidores MCP locales siguen vivos entre mensajes: arrancar un proceso
 * (p. ej. `npx …`) tarda segundos, así que se reutiliza mientras su
 * configuración no cambie. Se cierran al salir.
 */

const pool = new Map<
  string,
  { signature: string; client: Promise<MCPClient> }
>()

function signature(server: LocalServer) {
  return JSON.stringify([server.command, server.args, server.env])
}

export function getLocalClient(server: LocalServer): Promise<MCPClient> {
  const current = pool.get(server.id)
  if (current && current.signature === signature(server)) return current.client

  if (current)
    void current.client.then((client) => client.close()).catch(() => {})
  const client = createMCPClient({
    clientName: SITE.brand.name,
    transport: new Experimental_StdioMCPTransport({
      command: server.command,
      args: server.args,
      env: { ...(process.env as Record<string, string>), ...server.env },
      stderr: "ignore"
    })
  })
  // Si no arrancó, el próximo intento vuelve a probar.
  client.catch(() => pool.delete(server.id))
  pool.set(server.id, { signature: signature(server), client })
  return client
}

export async function closeLocalClient(id: string): Promise<void> {
  const current = pool.get(id)
  pool.delete(id)
  await current?.client.then((client) => client.close()).catch(() => {})
}

process.once("exit", () => {
  for (const { client } of pool.values()) {
    void client.then((item) => item.close()).catch(() => {})
  }
})
