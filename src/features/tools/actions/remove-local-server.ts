"use server"

import { readLocalServers, writeLocalServers } from "@/libs/mcp/local-servers"
import { closeLocalClient } from "@/libs/mcp/stdio-pool"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/** Quita un servidor MCP local de este equipo (y lo apaga). */
export async function removeLocalServer(id: string): Promise<ActionResult> {
  const { user } = await getSession()
  if (!user) return { error: NO_SESSION }

  await closeLocalClient(id)
  writeLocalServers(readLocalServers().filter((server) => server.id !== id))
  return {}
}
