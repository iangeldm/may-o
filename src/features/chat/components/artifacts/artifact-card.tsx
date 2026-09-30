"use client"

import { useState } from "react"
import {
  AppWindowIcon,
  ChevronDownIcon,
  FileTextIcon,
  GlobeIcon,
  LoaderCircleIcon
} from "lucide-react"
import type { Artifact } from "../../libs/artifacts"
import { DownloadMenu } from "./download-menu"

// Qué es, en la tarjeta y en el panel.
export const ARTIFACT_KINDS = {
  html: { label: "Código · HTML", Icon: AppWindowIcon, Sheet: GlobeIcon },
  markdown: { label: "Documento · MD", Icon: FileTextIcon, Sheet: FileTextIcon }
}

/**
 * El artefacto dentro del mensaje: su hoja en miniatura, el título y
 * "Descargar". Tocar la tarjeta lo abre en el panel.
 */
export function ArtifactCard({
  artifact,
  active,
  onOpen
}: {
  artifact: Artifact
  active: boolean
  onOpen: () => void
}) {
  const [error, setError] = useState("")
  const { label, Sheet } = ARTIFACT_KINDS[artifact.type]

  return (
    <div className="flex max-w-xl flex-col gap-1">
      <div
        className={`flex items-center gap-3 rounded-xl p-2 pr-3 transition-colors ${
          active ? "bg-muted" : "bg-sidebar hover:bg-muted/70"
        }`}
      >
        <button
          type="button"
          onClick={onOpen}
          aria-pressed={active}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          {/* Una hoja sobre otra: el archivo en miniatura. */}
          <span className="relative grid h-12 w-14 shrink-0 place-items-center rounded-lg bg-background">
            <span className="absolute top-2 left-3 h-9 w-7 rounded-md bg-muted/60" />
            <span className="relative grid h-9 w-7 translate-x-1 -translate-y-0.5 place-items-center rounded-md bg-muted text-muted-foreground">
              {artifact.complete ? (
                <Sheet className="size-3.5" />
              ) : (
                <LoaderCircleIcon className="size-3.5 animate-spin" />
              )}
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">
              {artifact.title}
            </span>
            <span className="text-xs text-muted-foreground">
              {artifact.complete ? label : creatingLabel(artifact.content)}
            </span>
          </span>
        </button>

        {artifact.complete && (
          <DownloadMenu
            artifact={artifact}
            onError={setError}
          >
            <button
              type="button"
              className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-background px-3 text-sm font-medium transition-colors hover:bg-muted aria-expanded:bg-muted"
            >
              Descargar
              {artifact.type === "markdown" && (
                <ChevronDownIcon className="size-3.5 text-muted-foreground" />
              )}
            </button>
          </DownloadMenu>
        )}
      </div>
      {error && <p className="px-2 text-xs text-destructive">{error}</p>}
    </div>
  )
}

// "Creando…" y, en cuanto llega código, cuántas líneas lleva.
function creatingLabel(content: string) {
  const lines = content.trim() ? content.split("\n").length : 0
  return lines > 0 ? `Creando… · ${lines} líneas` : "Creando…"
}
