"use client"

import type { ReactElement } from "react"
import { DownloadIcon } from "lucide-react"
import { Slot } from "radix-ui"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import {
  type Artifact,
  artifactFileName,
  artifactPage
} from "../../libs/artifacts"

/**
 * Descargar un artefacto con el botón que se le pase (`children`). Una página
 * se baja directo como .html; un documento abre un menú: PDF (la misma hoja
 * que se ve, por la impresión del navegador), Word o Markdown.
 */
export function DownloadMenu({
  artifact,
  onError,
  children
}: {
  artifact: Artifact
  onError: (message: string) => void
  children: ReactElement
}) {
  if (artifact.type === "html") {
    return <Slot.Root onClick={() => saveText(artifact)}>{children}</Slot.Root>
  }

  // Word se carga solo al pedirlo, para no sumar la librería `docx` al chat.
  async function asWord() {
    try {
      const { wordDocument } = await import("../../libs/word-document")
      const file = await wordDocument(artifact.content, artifact.title)
      saveFile(file, artifactFileName(artifact, "docx"))
    } catch {
      onError("No se pudo crear el archivo de Word. Intenta de nuevo.")
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="rounded-xl"
      >
        <DropdownMenuItem onSelect={() => printPage(artifactPage(artifact))}>
          PDF
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={asWord}>Word (.docx)</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => saveText(artifact)}>
          Markdown (.md)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** "Descargar todo": los artefactos de una respuesta en un .zip. */
export function DownloadAll({ artifacts }: { artifacts: Artifact[] }) {
  async function download() {
    const { default: JSZip } = await import("jszip")
    const zip = new JSZip()
    for (const artifact of artifacts) {
      zip.file(artifactFileName(artifact), artifact.content)
    }
    saveFile(await zip.generateAsync({ type: "blob" }), "artefactos.zip")
  }

  return (
    <button
      type="button"
      onClick={download}
      className="flex h-8 w-fit items-center gap-2 rounded-lg bg-sidebar px-3 text-sm font-medium transition-colors hover:bg-muted"
    >
      <DownloadIcon className="size-4" />
      Descargar todo
    </button>
  )
}

function saveText(artifact: Artifact) {
  saveFile(
    new Blob([artifact.content], {
      type: `text/${artifact.type};charset=utf-8`
    }),
    artifactFileName(artifact)
  )
}

function saveFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

// Imprime la hoja en un iframe oculto sin scripts; ahí se elige "Guardar como PDF".
function printPage(html: string) {
  const frame = document.createElement("iframe")
  frame.setAttribute("sandbox", "allow-modals allow-same-origin")
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0"
  frame.srcdoc = html
  frame.onload = () => {
    const page = frame.contentWindow
    if (!page) return frame.remove()
    page.addEventListener("afterprint", () => frame.remove())
    page.print()
  }
  document.body.append(frame)
}
