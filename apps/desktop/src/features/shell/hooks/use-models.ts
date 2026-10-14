"use client"

import { useMemo } from "react"
import { getModels } from "@/features/chat/actions/get-models"
import { getLocalModels } from "@/features/work/actions/get-local-models"
import { useActionData } from "@/hooks/use-action-data"
import { useBrowserModels } from "@/hooks/use-browser-models"
import { useLocalModelsVersion } from "@/hooks/use-local-models-version"
import { visibleModels } from "@/libs/ai/model-visibility"
import { DEFAULT_MODEL, type ModelInfo } from "@/libs/ai/models"
import type { Profile } from "@/types/profile"

// Mientras cargan (o sin ninguno): el automático.
const FALLBACK: ModelInfo[] = [DEFAULT_MODEL]

/**
 * Se vuelven a pedir al cambiar las claves o los de pago. `models` es la
 * lista completa (firma respuestas viejas); `chatModels` y `battleModels`,
 * lo que se ve al elegir uno, sin los ocultos en Configuración → Modelos.
 * `workModels`: los de Work y la voz, que suman los de este equipo (locales y
 * claves propias; el chat no los ve porque va por May-O Server).
 */
export function useModels(profile: Profile) {
  const modelsKey = [
    profile.showPaidModels,
    ...profile.providers.map((provider) => provider.id + provider.keyHint)
  ].join(",")

  const { data } = useActionData(getModels, modelsKey)

  const localVersion = useLocalModelsVersion()
  const local = useActionData(getLocalModels, `${modelsKey}#${localVersion}`)

  const browser = useBrowserModels()
  const failedProviders: string[] = [
    ...(data?.failed ?? []),
    ...(local.data?.failed ?? [])
  ]

  // Los del servidor, los descargados en este navegador y los de este equipo.
  const models = useMemo(() => {
    const fromServer = data?.models.length ? data.models : FALLBACK
    return [...fromServer, ...browser.models, ...(local.data?.models ?? [])]
  }, [data, browser.models, local.data])

  const visible = useMemo(
    () => visibleModels(models, profile.hiddenModels),
    [models, profile.hiddenModels]
  )
  const chatModels = useMemo(
    () => visible.filter((model) => !model.local),
    [visible]
  )
  // Work y la voz: sin los del navegador; si un modelo está local y en la cuenta, una vez.
  const workModels = useMemo(() => {
    const seen = new Set<string>()
    return [...visible]
      .sort((a, b) => Number(Boolean(b.local)) - Number(Boolean(a.local)))
      .filter((model) => {
        if (model.source === "browser" || seen.has(model.id)) return false
        seen.add(model.id)
        return true
      })
  }, [visible])
  // La batalla corre varios a la vez: los del navegador (uno por GPU) no van.
  const battleModels = (
    profile.hideModelsInBattle ? chatModels : models
  ).filter((model) => model.source !== "browser" && !model.local)

  return {
    models,
    chatModels,
    battleModels,
    workModels,
    failedProviders,
    loading: data === null
  }
}
