"use server"

import { readLocalServers } from "@/libs/mcp/local-servers"
import { getSession } from "@/libs/supabase/session"
import type { LocalServerSummary } from "../types"

/** Los servidores MCP locales de este equipo (`[]` sin sesión o en la web). */
export async function getLocalServers(): Promise<LocalServerSummary[]> {
  const { user } = await getSession()
  if (!user) return []
  return readLocalServers().map((server) => ({
    id: server.id,
    name: server.name,
    command: server.command,
    args: server.args,
    enabled: server.enabled,
    approval: server.approval,
    tools: server.tools.map((tool) => tool.name)
  }))
}
