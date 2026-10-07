"use server"

import type { ModelInfo } from "@/libs/ai/models"
import { getProviderCredentials } from "@/libs/ai/server/credentials"
import { listModels } from "@/libs/ai/server/provider-models"
import { getProfile } from "@/libs/profile"

/** Los modelos de todas las claves del usuario. `failed`: proveedores que no respondieron. */
export async function getModels(): Promise<{
  models: ModelInfo[]
  failed: string[]
}> {
  const profile = await getProfile()
  if (!profile) return { models: [], failed: [] }

  const credentials = await getProviderCredentials()
  return listModels(credentials, profile.showPaidModels)
}
