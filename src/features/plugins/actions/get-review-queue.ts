"use server"

import { api } from "@/libs/api/server"
import type { PluginDetail } from "../types"

/** Los plugins que esperan revisión, del más viejo al más nuevo (para admins). */
export async function getReviewQueue(): Promise<PluginDetail[]> {
  return api.get<PluginDetail[]>("/plugins/review").catch(() => [])
}
