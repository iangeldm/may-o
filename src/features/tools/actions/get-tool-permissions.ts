"use server"

import { api } from "@/libs/api/server"
import type { ToolPermission } from "../types"

/** Las herramientas que la persona permitió "siempre", las más nuevas arriba. */
export async function getToolPermissions(): Promise<ToolPermission[]> {
  return api.get<ToolPermission[]>("/tool-permissions").catch(() => [])
}
