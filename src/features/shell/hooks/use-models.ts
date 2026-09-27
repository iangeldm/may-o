"use client"

import { getModels } from "@/features/chat/actions/get-models"
import { useActionData } from "@/hooks/use-action-data"
import { DEFAULT_MODEL, type ModelInfo } from "@/libs/ai/models"
import type { Profile } from "@/types/profile"

// Mientras cargan (o sin ninguno): el automático.
const FALLBACK: ModelInfo[] = [DEFAULT_MODEL]

/** Se vuelven a pedir al cambiar las claves o los de pago. */
export function useModels(profile: Profile) {
  const modelsKey = [
    profile.showPaidModels,
    ...profile.providers.map((provider) => provider.id + provider.keyHint)
  ].join(",")

  const { data } = useActionData(getModels, modelsKey)

  const models = data?.models.length ? data.models : FALLBACK
  const failedProviders: string[] = data?.failed ?? []

  return { models, failedProviders, loading: data === null }
}
