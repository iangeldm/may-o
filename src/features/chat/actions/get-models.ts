"use server"

import type { ModelInfo } from "@/libs/ai/models"
import { api } from "@/libs/api/server"

/** Los modelos de todas las claves del usuario. `failed`: proveedores que no respondieron. */
export async function getModels(): Promise<{
  models: ModelInfo[]
  failed: string[]
}> {
  return api
    .get<{ models: ModelInfo[]; failed: string[] }>("/models")
    .catch(() => ({ models: [], failed: [] }))
}
