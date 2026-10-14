// Copiado de may-o/src/features/tools/libs/connection-status.ts (scripts/sync-shared.mjs). No editar aquí.
import type { StatusTone } from "@/components/status-pill"
import type { Connection } from "../types"

/** Cómo está una conexión, para mostrarlo con su color. */
export interface ConnectionStatus {
  tone: StatusTone
  label: string
}

export function connectionStatus(
  connection: Pick<Connection, "enabled" | "needsLogin" | "lastError">
): ConnectionStatus {
  if (!connection.enabled) return { tone: "neutral", label: "Apagada" }
  if (connection.needsLogin) {
    return { tone: "warning", label: "Falta iniciar sesión" }
  }
  if (connection.lastError) return { tone: "danger", label: "Con error" }
  return { tone: "success", label: "Conectada" }
}

/** El estado de cada conector del catálogo que la persona ya agregó. */
export function catalogStatuses(
  connections: Connection[]
): Record<string, ConnectionStatus> {
  const statuses: Record<string, ConnectionStatus> = {}
  for (const connection of connections) {
    if (connection.catalogId) {
      statuses[connection.catalogId] = connectionStatus(connection)
    }
  }
  return statuses
}
