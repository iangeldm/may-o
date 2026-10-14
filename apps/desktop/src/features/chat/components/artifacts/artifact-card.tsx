"use client"

import { useState } from "react"
import {
  AppWindowIcon,
  ChevronDownIcon,
  FileTextIcon,
  GlobeIcon,
  LoaderCircleIcon
} from "lucide-react"
import { DOWNLOAD_BUTTON, FileRow } from "@/components/file-row"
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
    <FileRow
      icon={
        artifact.complete ? (
          <Sheet className="size-3.5" />
        ) : (
          <LoaderCircleIcon className="size-3.5 animate-spin" />
        )
      }
      title={artifact.title}
      caption={artifact.complete ? label : creatingLabel(artifact.content)}
      onOpen={onOpen}
      active={active}
      error={error}
      action={
        artifact.complete && (
          <DownloadMenu
            artifact={artifact}
            onError={setError}
          >
            <button
              type="button"
              className={DOWNLOAD_BUTTON}
            >
              Descargar
              {artifact.type === "markdown" && (
                <ChevronDownIcon className="size-3.5 text-muted-foreground" />
              )}
            </button>
          </DownloadMenu>
        )
      }
    />
  )
}

// "Creando…" y, en cuanto llega código, cuántas líneas lleva.
function creatingLabel(content: string) {
  const lines = content.trim() ? content.split("\n").length : 0
  return lines > 0 ? `Creando… · ${lines} líneas` : "Creando…"
}
