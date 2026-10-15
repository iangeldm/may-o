"use server"

import { api } from "@/libs/api/server"
import type { WorkUsage } from "../types"

/** Lo que usaste en Work del escritorio; `null` si falló (servidores viejos no lo tienen). */
export async function getWorkUsage(): Promise<WorkUsage | null> {
  return api.get<WorkUsage>("/usage/work").catch(() => null)
}
