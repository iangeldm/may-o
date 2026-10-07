import type { SkillCommand } from "@/features/skills/types"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/*
 * Lo que el cuadro de texto usa de skills y conectores
 * (may-o/src/features/skills/actions/get-skill-commands.ts y
 * may-o/src/features/tools/actions/toggle-connection.ts, allow-tool.ts).
 */

/** Los comandos "/" de las skills activas, para el menú del cuadro de texto. */
export async function getSkillCommands(): Promise<SkillCommand[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("skills")
    .select("id, command, name, description")
    .eq("user_id", user.id)
    .eq("enabled", true)
    .not("command", "is", null)
    .order("command")

  return (data ?? []).map((row) => ({
    id: row.id,
    command: row.command ?? "",
    name: row.name,
    description: row.description
  }))
}

/** Una conexión con su interruptor (sin claves: la app no las lee). */
export interface ConnectionSwitch {
  id: string
  name: string
  enabled: boolean
}

/** Las conexiones MCP del usuario, solo nombre y si está activa. */
export async function getConnectionSwitches(): Promise<ConnectionSwitch[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("mcp_connections")
    .select("id, name, enabled")
    .eq("user_id", user.id)
    .order("created_at")
  return data ?? []
}

/** Activa o apaga una conexión (apagada, sus herramientas no se ofrecen). */
export async function toggleConnection(
  connectionId: string,
  enabled: boolean
): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("mcp_connections")
    .update({ enabled, updated_at: new Date().toISOString() })
    .eq("id", connectionId)
    .eq("user_id", user.id)
  if (error) return { error: SAVE_ERROR }
  return {}
}

/** Desde ahora se usa sin pedir permiso. Se quita en Conectores → Permisos. */
export async function allowTool(tool: string): Promise<ActionResult> {
  const name = tool.trim()
  if (!name || name.length > 128) return { error: "Herramienta no válida." }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("tool_permissions")
    .upsert({ user_id: user.id, tool: name }, { ignoreDuplicates: true })
  if (error) return { error: SAVE_ERROR }
  return {}
}
