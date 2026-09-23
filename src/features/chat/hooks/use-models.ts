"use client"

import type { Profile } from "@/features/user"
import { useActionData } from "@/hooks/use-action-data"
import { getModels } from "../actions/get-models"
import { DEFAULT_MODEL, type ModelInfo } from "../libs/models"

// Mientras cargan (o sin ninguno): el automático.
const FALLBACK: ModelInfo[] = [DEFAULT_MODEL]

/** Los modelos del usuario. Se vuelven a pedir al cambiar sus claves o los de pago. */
export function useModels(profile: Profile) {
  const modelsKey = [
    profile.showPaidModels,
    ...profile.providers.map((provider) => provider.id + provider.keyHint)
  ].join(",")

  const { data } = useActionData(getModels, modelsKey)

  const models = data?.models.length ? data.models : FALLBACK
  const failedProviders: string[] = data?.failed ?? []

  return { models, failedProviders }
}
