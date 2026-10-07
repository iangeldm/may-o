"use server"

import { z } from "zod"
import {
  localServerSchema,
  localServersAllowed,
  readLocalServers,
  writeLocalServers
} from "@/libs/mcp/local-servers"
import { describeTools } from "@/libs/mcp/mcp-client"
import { closeLocalClient, getLocalClient } from "@/libs/mcp/stdio-pool"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

const inputSchema = z.object({
  id: z.string().max(40).nullable(),
  name: z.string().trim().min(1, "Ponle un nombre.").max(40),
  command: z.string().trim().min(1, "Escribe el comando.").max(300),
  args: z.array(z.string().max(500)).max(30),
  approval: z.enum(["always", "writes", "never"]),
  enabled: z.boolean()
})

/**
 * Agrega o cambia un servidor MCP local: lo arranca, lee sus herramientas y,
 * si respondió, lo guarda en este equipo.
 */
export async function saveLocalServer(
  input: z.input<typeof inputSchema>
): Promise<ActionResult> {
  if (!localServersAllowed()) {
    return {
      error: "Los servidores locales solo existen en May-O para escritorio."
    }
  }
  const parsed = inputSchema.safeParse(input)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Revisa los datos." }
  }
  const { user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const servers = readLocalServers()
  const id = parsed.data.id ?? crypto.randomUUID().slice(0, 8)
  const previous = servers.find((server) => server.id === id)
  const server = localServerSchema.parse({
    ...previous,
    ...parsed.data,
    id,
    env: previous?.env ?? {}
  })

  // Si se apaga, no hace falta arrancarlo para guardarlo.
  if (server.enabled) {
    try {
      await closeLocalClient(id)
      server.tools = await describeTools(await getLocalClient(server))
    } catch (error) {
      await closeLocalClient(id)
      const detail = error instanceof Error ? error.message.slice(0, 160) : ""
      return {
        error: `No arrancó. ${detail || "Revisa el comando y sus argumentos."}`
      }
    }
  } else {
    await closeLocalClient(id)
  }

  writeLocalServers([...servers.filter((item) => item.id !== id), server])
  return {
    message: server.enabled
      ? `Listo: ${server.tools.length} herramientas de ${server.name}.`
      : "Guardado (apagado)."
  }
}
