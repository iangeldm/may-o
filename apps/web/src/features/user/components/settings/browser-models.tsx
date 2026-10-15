"use client"

import { useState, useSyncExternalStore } from "react"
import { DownloadIcon, LoaderCircleIcon, Trash2Icon } from "lucide-react"
import { FormMessage } from "@/components/form/form-message"
import { StatusPill } from "@/components/status-pill"
import {
  notifyBrowserModelsChanged,
  useBrowserModels
} from "@/hooks/use-browser-models"
import { BROWSER_MODELS, type BrowserModel } from "@/libs/ai/browser/catalog"
import { download, hasWebGPU, remove } from "@/libs/ai/browser/engine"
import { formatBytes } from "@/libs/format"
import { SettingsCard } from "./setting-rows"
import { TabSection } from "./tab-section"
import { TabEmpty } from "./tab-status"

// WebGPU solo se conoce en el navegador: en el servidor se asume que no hay.
const subscribe = () => () => {}

/** Descargar o borrar modelos que corren en este navegador (WebLLM). */
export function BrowserModels() {
  const supported = useSyncExternalStore(subscribe, hasWebGPU, () => false)
  const { downloaded } = useBrowserModels()
  // El que se está descargando, con su avance (0 a 1) y el texto de WebLLM.
  const [progress, setProgress] = useState<{
    id: string
    value: number
    text: string
  } | null>(null)
  const [error, setError] = useState("")

  async function get(model: BrowserModel) {
    setError("")
    setProgress({ id: model.id, value: 0, text: "Preparando…" })
    try {
      await download(model.id, (report) =>
        setProgress({ id: model.id, value: report.progress, text: report.text })
      )
      notifyBrowserModelsChanged()
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : `No pudimos descargar ${model.name}.`
      )
    } finally {
      setProgress(null)
    }
  }

  async function drop(model: BrowserModel) {
    setError("")
    try {
      await remove(model.id)
      notifyBrowserModelsChanged()
    } catch {
      setError(`No pudimos borrar ${model.name}. Intenta de nuevo.`)
    }
  }

  return (
    <TabSection
      title="En tu navegador"
      description="Se descargan una vez y corren en tu equipo: sin clave, gratis y sin mandar tus mensajes a otro servicio. Más lentos, sin herramientas ni archivos."
    >
      {!supported ? (
        <TabEmpty>
          Tu navegador no tiene WebGPU. Usa Chrome o Edge en un computador.
        </TabEmpty>
      ) : (
        <SettingsCard as="ul">
          {BROWSER_MODELS.map((model) => {
            const isDownloaded = downloaded.includes(model.id)
            const current = progress?.id === model.id ? progress : null

            return (
              <li
                key={model.id}
                className="flex flex-col gap-3 bg-sidebar px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm font-medium">{model.name}</span>
                    <span className="truncate text-xs text-muted-foreground tabular-nums">
                      {model.maker} · {formatBytes(model.sizeMb * 1024 * 1024)}{" "}
                      · 4K contexto
                    </span>
                  </span>
                  {isDownloaded ? (
                    <>
                      <StatusPill tone="success">Descargado</StatusPill>
                      <button
                        type="button"
                        onClick={() => drop(model)}
                        aria-label={`Borrar ${model.name} del navegador`}
                        title="Borrar del navegador"
                        className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2Icon className="size-4" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => get(model)}
                      disabled={progress !== null}
                      className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-background px-3 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-60"
                    >
                      {current ? (
                        <LoaderCircleIcon className="size-3.5 animate-spin" />
                      ) : (
                        <DownloadIcon className="size-3.5" />
                      )}
                      {current
                        ? `${Math.round(current.value * 100)}%`
                        : "Descargar"}
                    </button>
                  )}
                </div>

                {current && (
                  <div className="flex flex-col gap-1.5">
                    <div
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(current.value * 100)}
                      aria-label={`Descargando ${model.name}`}
                      className="h-1.5 overflow-hidden rounded-full bg-muted"
                    >
                      <div
                        className="h-full rounded-full bg-foreground transition-[width]"
                        style={{ width: `${current.value * 100}%` }}
                      />
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {current.text}
                    </p>
                  </div>
                )}
              </li>
            )
          })}
        </SettingsCard>
      )}
      <FormMessage result={{ error }} />
    </TabSection>
  )
}
