import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import "server-only"
import { z } from "zod"
import type { StoredTool } from "./mcp-client"

/*
 * Servidores MCP locales (stdio): un programa de este computador que May-O
 * arranca y con el que habla por su entrada y salida (filesystem, git…).
 * Solo en el escritorio: el servidor de Next corre en la máquina de la
 * persona. Se guardan en <userData>/mcp-local.json y no en Supabase: el
 * comando y sus rutas son de este equipo.
 */

export const localServerSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(40),
  command: z.string().trim().min(1).max(300),
  args: z.array(z.string().max(500)).max(30),
  env: z.record(z.string().max(80), z.string().max(2000)).default({}),
  enabled: z.boolean().default(true),
  approval: z.enum(["always", "writes", "never"]).default("writes"),
  /** Las herramientas que ofreció al probarlo (para no arrancarlo en cada mensaje). */
  tools: z.array(z.custom<StoredTool>()).default([])
})

export type LocalServer = z.infer<typeof localServerSchema>

/** Solo en May-O Desktop (el servidor corre en el equipo de la persona). */
export function localServersAllowed(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_LOCAL_MODELS === "true"
}

/** <userData>/mcp-local.json. Electron pasa la carpeta; en desarrollo, la de Electron por nombre. */
function configFile() {
  const dir =
    process.env.MAYO_USER_DATA ??
    path.join(
      process.env.APPDATA ?? path.join(process.env.HOME ?? ".", ".config"),
      "may-o-desktop"
    )
  return path.join(dir, "mcp-local.json")
}

export function readLocalServers(): LocalServer[] {
  if (!localServersAllowed()) return []
  const file = configFile()
  if (!existsSync(file)) return []
  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as {
      servers?: unknown[]
    }
    return (raw.servers ?? []).flatMap((item) => {
      const parsed = localServerSchema.safeParse(item)
      return parsed.success ? [parsed.data] : []
    })
  } catch {
    return []
  }
}

export function writeLocalServers(servers: LocalServer[]): void {
  const file = configFile()
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify({ servers }, null, 2))
}
