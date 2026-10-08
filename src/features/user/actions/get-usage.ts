"use server"

import { api } from "@/libs/api/server"
import type { ModelUsage } from "../types"

/** Uso por modelo (tokens y costo), del más usado al menos usado. */
export async function getUsage(): Promise<ModelUsage[]> {
  return api.get<ModelUsage[]>("/usage").catch(() => [])
}
