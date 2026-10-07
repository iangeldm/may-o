import { useEffect, useMemo, useState } from "react"
import { visibleModels } from "@/libs/ai/model-visibility"
import { DEFAULT_MODEL, type ModelInfo } from "@/libs/ai/models"
import { apiJson } from "@/libs/api"
import type { Profile } from "@/types/profile"

// Mientras cargan (o sin ninguno): el automático.
const FALLBACK: ModelInfo[] = [DEFAULT_MODEL]

interface ModelsResponse {
  models: ModelInfo[]
  failed: string[]
}

/**
 * Port de may-o/src/features/shell/hooks/use-models.ts. La lista viene de
 * /api/models (necesita las claves, que solo tiene el servidor). Sin los
 * modelos del navegador: en la app no hay WebGPU.
 */
export function useModels(profile: Profile | null) {
  // La respuesta y las claves con que se pidió: si cambian, está cargando.
  const [loaded, setLoaded] = useState<{
    key: string
    data: ModelsResponse
  } | null>(null)

  const modelsKey = profile
    ? [
        profile.showPaidModels,
        ...profile.providers.map((provider) => provider.id + provider.keyHint)
      ].join(",")
    : null

  useEffect(() => {
    if (modelsKey === null) return
    let cancelled = false
    apiJson<ModelsResponse>("/api/models").then((response) => {
      if (cancelled) return
      setLoaded({
        key: modelsKey,
        data: response ?? { models: [], failed: [] }
      })
    })
    return () => {
      cancelled = true
    }
  }, [modelsKey])

  const data = loaded?.key === modelsKey ? loaded.data : null

  const models = useMemo(
    () => (data?.models.length ? data.models : FALLBACK),
    [data]
  )
  const hidden = profile?.hiddenModels
  const chatModels = useMemo(
    () => visibleModels(models, hidden ?? []),
    [models, hidden]
  )

  return {
    models,
    chatModels,
    failedProviders: data?.failed ?? [],
    loading: data === null
  }
}
