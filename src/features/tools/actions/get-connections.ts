"use server"

import { api } from "@/libs/api/server"
import type { Connection } from "../types"

/** Las conexiones MCP del usuario, sin sus claves (solo los últimos 4). */
export async function getConnections(): Promise<Connection[]> {
  return api.get<Connection[]>("/connections").catch(() => [])
}
