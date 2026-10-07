"use server"

import { getSession } from "@/libs/supabase/session"
import { PLUGIN_COLUMNS, toPluginDetail } from "../libs/to-plugin"
import type { PluginDetail } from "../types"

/** Un plugin por su slug (si la persona puede verlo), con todo lo que trae. */
export async function getPlugin(slug: string): Promise<PluginDetail | null> {
  const { supabase, user } = await getSession()
  if (!user) return null

  const { data: row } = await supabase
    .from("plugins")
    .select(PLUGIN_COLUMNS)
    .eq("slug", slug)
    .maybeSingle()
  if (!row) return null

  const { data: install } = await supabase
    .from("plugin_installs")
    .select("version")
    .eq("user_id", user.id)
    .eq("plugin_id", row.id)
    .maybeSingle()

  return toPluginDetail(row, user.id, install?.version ?? null)
}
