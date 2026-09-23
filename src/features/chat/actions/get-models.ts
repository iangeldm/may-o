"use server"

import { getProfile } from "@/features/user/actions/get-profile"
import { getProviderCredentials } from "@/features/user/libs/provider-credentials"
import type { ModelInfo } from "../libs/models"
import { listModels } from "../libs/provider-models"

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
