import type { SkillCommand } from "@/features/skills/types"
import { api, apiError } from "@/libs/api"
import type { ActionResult } from "@/types/action-result"
import type { Connection } from "../types"

/*
 * Lo que el cuadro de texto usa de skills y conectores (May-O Server:
 * /api/skills/commands, /api/connections y /api/tool-permissions).
 */

/** Los comandos "/" de las skills activas, para el menú del cuadro de texto. */
export async function getSkillCommands(): Promise<SkillCommand[]> {
  return api.get<SkillCommand[]>("/skills/commands").catch(() => [])
}

/** Una conexión con su interruptor. */
export interface ConnectionSwitch {
  id: string
  name: string
  enabled: boolean
}

/** Las conexiones MCP del usuario, solo nombre y si está activa. */
export async function getConnectionSwitches(): Promise<ConnectionSwitch[]> {
  const connections = await api
    .get<Connection[]>("/connections")
    .catch(() => [])
  return connections.map(({ id, name, enabled }) => ({ id, name, enabled }))
}

/** Activa o apaga una conexión (apagada, sus herramientas no se ofrecen). */
export async function toggleConnection(
  connectionId: string,
  enabled: boolean
): Promise<ActionResult> {
  return api
    .patch<ActionResult>(`/connections/${connectionId}/enabled`, { enabled })
    .catch(apiError)
}

/** Desde ahora se usa sin pedir permiso. Se quita en Conectores → Permisos. */
export async function allowTool(tool: string): Promise<ActionResult> {
  return api.post<ActionResult>("/tool-permissions", { tool }).catch(apiError)
}
