"use client"

import { useMemo } from "react"
import { getModels } from "@/features/chat/actions/get-models"
import { useActionData } from "@/hooks/use-action-data"
import { useBrowserModels } from "@/hooks/use-browser-models"
import { visibleModels } from "@/libs/ai/model-visibility"
import { DEFAULT_MODEL, type ModelInfo } from "@/libs/ai/models"
import type { Profile } from "@/types/profile"

// Mientras cargan (o sin ninguno): el automático.
const FALLBACK: ModelInfo[] = [DEFAULT_MODEL]

/**
 * Se vuelven a pedir al cambiar las claves o los de pago. `models` es la
 * lista completa (firma respuestas viejas); `chatModels` y `battleModels`,
 * lo que se ve al elegir uno, sin los ocultos en Configuración → Modelos.
 */
export function useModels(profile: Profile) {
  const modelsKey = [
    profile.showPaidModels,
    ...profile.providers.map((provider) => provider.id + provider.keyHint)
  ].join(",")

  const { data } = useActionData(getModels, modelsKey)

  const browser = useBrowserModels()
  const failedProviders: string[] = data?.failed ?? []

  // Los del servidor y los descargados en este navegador.
  const models = useMemo(() => {
    const fromServer = data?.models.length ? data.models : FALLBACK
    return [...fromServer, ...browser.models]
  }, [data, browser.models])

  const chatModels = useMemo(
    () => visibleModels(models, profile.hiddenModels),
    [models, profile.hiddenModels]
  )
  // La batalla corre varios a la vez: los del navegador (uno por GPU) no van.
  const battleModels = (
    profile.hideModelsInBattle ? chatModels : models
  ).filter((model) => model.source !== "browser")

  return {
    models,
    chatModels,
    battleModels,
    failedProviders,
    loading: data === null
  }
}
