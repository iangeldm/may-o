"use server"

import type { ModelInfo } from "@/libs/ai/models"
import { listLocalModels } from "@/libs/ai/server/local-catalog"
import { localWorkAvailable } from "../libs/local-store"

/**
 * Los modelos que Work y la voz llaman desde este equipo (servidores locales y
 * claves propias). `failed`: los configurados que no respondieron.
 */
export async function getLocalModels(): Promise<{
  models: ModelInfo[]
  failed: string[]
}> {
  if (!localWorkAvailable()) return { models: [], failed: [] }
  return listLocalModels().catch(() => ({ models: [], failed: [] }))
}
