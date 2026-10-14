"use server"

import { api } from "@/libs/api/server"
import type { PluginDetail } from "../types"

/** Un plugin por su slug (si la persona puede verlo), con todo lo que trae. */
export async function getPlugin(slug: string): Promise<PluginDetail | null> {
  return api
    .get<PluginDetail | null>(`/plugins/${encodeURIComponent(slug)}`)
    .catch(() => null)
}
