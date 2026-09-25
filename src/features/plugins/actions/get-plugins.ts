"use server"

import { getSession } from "@/libs/supabase/session"
import { PLUGIN_COLUMNS, toPluginSummary } from "../libs/to-plugin"
import type { PluginSummary } from "../types"

/**
 * Publicados y los propios (todos si es admin), marcando los instalados. Se
 * filtra en el navegador.
 */
export async function getPlugins(): Promise<PluginSummary[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const [{ data: plugins }, { data: installs }] = await Promise.all([
    supabase.from("plugins").select(PLUGIN_COLUMNS),
    supabase
      .from("plugin_installs")
      .select("plugin_id, version")
      .eq("user_id", user.id)
  ])

  const installed = new Map(
    (installs ?? []).map((row) => [row.plugin_id, row.version])
  )
  return (plugins ?? []).map((row) =>
    toPluginSummary(row, user.id, installed.get(row.id) ?? null)
  )
}
