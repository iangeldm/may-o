import "server-only"
import { checkConnection } from "@/libs/mcp/check-connection"
import type { Supabase } from "@/libs/supabase/server"
import type { Manifest } from "./manifest"

/** Lo que salió de instalar: avisos para mostrar (comandos repetidos, servidores caídos). */
interface InstallReport {
  warnings: string[]
}

/**
 * Copia skills y conexiones con `plugin_id` (desinstalar las borra). Si algo
 * falla, deshace todo y lanza un error en español.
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

    // Con OAuth no se puede probar todavía: falta que la persona inicie sesión.
    await Promise.all(
      connectionIds.map(async (id, index) => {
        const connection = connections[index]
        if (connection.auth_type === "oauth") {
          warnings.push(
            `Para usar ${connection.name}, conéctalo en Extensiones → Mías → Conectores (inicias sesión).`
          )
          return
        }
        const check = await checkConnection(id)
        if ("error" in check) {
          warnings.push(`${connection.name} no respondió: ${check.error}`)
        }
      })
    )
  } catch {
    await removeInstalled(supabase, userId, pluginId)
    throw new Error("No pudimos instalar la extensión. Intenta de nuevo.")
  }

  return { warnings }
}

/**
 * Borra las skills, las conexiones y el registro de un plugin instalado.
 * `false` si algo no se pudo borrar.
 */
export async function removeInstalled(
  supabase: Supabase,
  userId: string,
  pluginId: string
): Promise<boolean> {
  const parts = await Promise.all([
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
  if (parts.some((part) => part.error)) return false

  const { error } = await supabase
    .from("plugin_installs")
    .delete()
    .eq("user_id", userId)
    .eq("plugin_id", pluginId)
  return !error
}
