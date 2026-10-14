"use server"

import { api } from "@/libs/api/server"
import type { PluginSummary } from "../types"

/**
 * Publicados y los propios (todos si es admin), marcando los instalados. Se
 * filtra en el navegador.
 */
export async function getPlugins(): Promise<PluginSummary[]> {
  return api.get<PluginSummary[]>("/plugins").catch(() => [])
}
