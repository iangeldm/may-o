import "server-only"
import { checkConnection } from "@/libs/mcp/check-connection"
import type { createClient } from "@/libs/supabase/server"
import type { Manifest } from "./manifest"

type Supabase = Awaited<ReturnType<typeof createClient>>

/** Lo que salió de instalar: avisos para mostrar (comandos repetidos, servidores caídos). */
export interface InstallReport {
  warnings: string[]
}

/**
 * Copia lo que trae el plugin a la cuenta de la persona: sus skills y sus
 * conexiones MCP, marcadas con `plugin_id` (desinstalar las borra). Un
 * comando que la persona ya usa se instala sin comando. Las conexiones se
 * prueban para traer sus herramientas. Si algo falla, deshace lo copiado y
 * lanza un error en español.
 */
export async function installManifest(
  supabase: Supabase,
  userId: string,
  pluginId: string,
  manifest: Manifest,
  secrets: Record<string, string>
): Promise<InstallReport> {
  const warnings: string[] = []

  const { data: taken } = await supabase
    .from("skills")
    .select("command")
    .eq("user_id", userId)
    .not("command", "is", null)
  const usedCommands = new Set((taken ?? []).map((row) => row.command))

  const skills = manifest.skills.map((skill) => {
    const clash = skill.command && usedCommands.has(skill.command)
    if (clash) {
      warnings.push(
        `Ya usabas /${skill.command}: “${skill.name}” quedó sin comando.`
      )
    }
    return {
      name: skill.name,
      description: skill.description,
      instructions: skill.instructions,
      command: clash ? null : (skill.command ?? null),
      plugin_id: pluginId
    }
  })

  const connections = manifest.mcp.map((server) => ({
    name: server.name,
    url: server.url,
    auth_type: server.auth,
    header_name: server.auth === "header" ? (server.headerName ?? null) : null,
    secret: secrets[server.name]?.trim() ?? "",
    plugin_id: pluginId
  }))

  try {
    if (skills.length > 0) {
      const { error } = await supabase.from("skills").insert(skills)
      if (error) throw error
    }

    let connectionIds: string[] = []
    if (connections.length > 0) {
      const { data, error } = await supabase
        .from("mcp_connections")
        .insert(connections)
        .select("id, name")
      if (error) throw error
      connectionIds = data.map((row) => row.id)
    }

    const { error } = await supabase
      .from("plugin_installs")
      .insert({ plugin_id: pluginId, version: manifest.version })
    if (error) throw error

    const checks = await Promise.all(connectionIds.map(checkConnection))
    checks.forEach((check, index) => {
      if ("error" in check) {
        warnings.push(`${connections[index].name} no respondió: ${check.error}`)
      }
    })
  } catch {
    await removeInstalled(supabase, userId, pluginId)
    throw new Error("No pudimos instalar la extensión. Intenta de nuevo.")
  }

  return { warnings }
}

/** Borra las skills, las conexiones y el registro de un plugin instalado. */
export async function removeInstalled(
  supabase: Supabase,
  userId: string,
  pluginId: string
): Promise<void> {
  await Promise.all([
    supabase
      .from("skills")
      .delete()
      .eq("user_id", userId)
      .eq("plugin_id", pluginId),
    supabase
      .from("mcp_connections")
      .delete()
      .eq("user_id", userId)
      .eq("plugin_id", pluginId)
  ])
  await supabase
    .from("plugin_installs")
    .delete()
    .eq("user_id", userId)
    .eq("plugin_id", pluginId)
}
