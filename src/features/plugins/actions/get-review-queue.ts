"use server"

import { getSession } from "@/libs/supabase/session"
import { PLUGIN_COLUMNS, toPluginDetail } from "../libs/to-plugin"
import type { PluginDetail } from "../types"

/** Los plugins que esperan revisión, del más viejo al más nuevo (para admins). */
export async function getReviewQueue(): Promise<PluginDetail[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("plugins")
    .select(PLUGIN_COLUMNS)
    .eq("status", "pending")
    .order("updated_at")

  return (data ?? []).map((row) => toPluginDetail(row, user.id, null))
}
