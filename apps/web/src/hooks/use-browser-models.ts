"use client"

import { useEffect, useMemo, useState } from "react"
import { BROWSER_MODELS, browserModelInfo } from "@/libs/ai/browser/catalog"
import { hasWebGPU, isDownloaded } from "@/libs/ai/browser/engine"
import type { ModelInfo } from "@/libs/ai/models"

// Al descargar o borrar uno, todas las pantallas que lo usan se enteran.
const CHANGED = "may-o:browser-models"

/** Avisa que cambiaron los modelos descargados (los hooks vuelven a revisar). */
export function notifyBrowserModelsChanged() {
  window.dispatchEvent(new Event(CHANGED))
}

/**
 * Los modelos del navegador ya descargados, listos para el selector. Sin
 * WebGPU, ninguno.
 */
export function useBrowserModels() {
  const [downloaded, setDownloaded] = useState<string[]>([])

  useEffect(() => {
    let cancelled = false
    // Revisa la caché del navegador al montar y cada vez que cambia.
    const load = () =>
      downloadedIds().then((ids) => {
        if (!cancelled) setDownloaded(ids)
      })

    void load()
    window.addEventListener(CHANGED, load)
    return () => {
      cancelled = true
      window.removeEventListener(CHANGED, load)
    }
  }, [])

  // Memorizado: el marco los une con los del servidor en cada render.
  const models: ModelInfo[] = useMemo(
    () =>
      BROWSER_MODELS.filter((model) => downloaded.includes(model.id)).map(
        browserModelInfo
      ),
    [downloaded]
  )

  return { models, downloaded }
}

/** Los del catálogo que ya están en la caché de este navegador. */
async function downloadedIds(): Promise<string[]> {
  if (!hasWebGPU()) return []
  const checks = await Promise.all(
    BROWSER_MODELS.map(async (model) =>
      (await isDownloaded(model.id).catch(() => false)) ? model.id : null
    )
  )
  return checks.filter((id) => id !== null)
}
