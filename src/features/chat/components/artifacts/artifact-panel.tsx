"use client"

import { type ComponentProps, useEffect, useState } from "react"
import {
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  Maximize2Icon,
  Minimize2Icon,
  XIcon
} from "lucide-react"
import { CodeView } from "@/components/markdown"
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
import { ARTIFACT_KINDS } from "./artifact-card"

const TAB_LABELS = {
  html: { preview: "Vista previa", code: "Código" },
  markdown: { preview: "Documento", code: "Markdown" }
}

/*
 * Qué puede hacer la página dentro del iframe. Ninguna tiene
 * `allow-same-origin`, así que no puede leer la app ni tu sesión.
 * - html: correr su JavaScript (juegos, apps).
 * - markdown: nada de scripts; sus enlaces abren en otra pestaña.
 */
const SANDBOX = {
  html: "allow-scripts allow-modals allow-forms",
  markdown: "allow-popups allow-popups-to-escape-sandbox"
}

/**
 * El artefacto abierto, a la derecha del chat (en el celular, a pantalla
 * completa). Mientras la IA lo escribe se ve el código; al terminar, la
 * vista previa. Se puede ampliar sin recargar la página.
 */
export function ArtifactPanel({
  artifact,
  onClose
}: {
  artifact: Artifact
  onClose: () => void
}) {
  const [tab, setTab] = useState<"preview" | "code">("preview")
  const [expanded, setExpanded] = useState(false)
  const [error, setError] = useState("")
  const shown = artifact.complete ? tab : "code"
  const { Icon } = ARTIFACT_KINDS[artifact.type]
  const labels = TAB_LABELS[artifact.type]

  // Esc sale de la pantalla completa (dentro del iframe, las teclas son de la página).
  useEffect(() => {
    if (!expanded) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [expanded])

  return (
    <aside
      aria-label={artifact.title}
      className={`flex flex-col bg-sidebar ${
        expanded
          ? "fixed inset-0 z-50"
          : "fixed inset-0 z-40 lg:static lg:z-auto lg:w-1/2 lg:shrink-0"
      }`}
    >
      <header className="flex h-14 shrink-0 items-center gap-2 px-3">
        <Icon className="size-4 shrink-0 text-muted-foreground" />
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
          {artifact.title}
        </h2>

        <div
          role="tablist"
          className="flex rounded-lg bg-background p-0.5"
        >
          {(["preview", "code"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={shown === value}
              disabled={value === "preview" && !artifact.complete}
              onClick={() => setTab(value)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-40 ${
                shown === value
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {labels[value]}
            </button>
          ))}
        </div>

        <CopyButton text={artifact.content} />
        <DownloadMenu
          artifact={artifact}
          onError={setError}
        />
        <IconButton
          label={expanded ? "Salir de pantalla completa" : "Pantalla completa"}
          onClick={() => setExpanded(!expanded)}
          className="hidden lg:grid"
        >
          {expanded ? (
            <Minimize2Icon className="size-4" />
          ) : (
            <Maximize2Icon className="size-4" />
          )}
        </IconButton>
        <IconButton
          label="Cerrar"
          onClick={onClose}
        >
          <XIcon className="size-4" />
        </IconButton>
      </header>

      {error && (
        <p
          role="alert"
          className="px-4 pb-2 text-xs font-medium text-destructive"
        >
          {error}
        </p>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
        {shown === "code" ? (
          <div className="min-h-0 flex-1 overflow-auto p-4">
            <CodeView
              code={artifact.content}
              language={artifact.type}
              isWriting={!artifact.complete}
            />
          </div>
        ) : (
          <iframe
            title={artifact.title}
            srcDoc={artifactPage(artifact)}
            sandbox={SANDBOX[artifact.type]}
            className="size-full flex-1 bg-white"
          />
        )}
      </div>
    </aside>
  )
}

/**
 * Descargar: una página como .html; un documento como PDF (la misma hoja que
 * se ve, por la impresión del navegador), Word o Markdown.
 */
function DownloadMenu({
  artifact,
  onError
}: {
  artifact: Artifact
  onError: (message: string) => void
}) {
  const asFile = () =>
    saveFile(
      new Blob([artifact.content], {
        type: `text/${artifact.type};charset=utf-8`
      }),
      artifactFileName(artifact)
    )

  if (artifact.type === "html") {
    return (
      <IconButton
        label="Descargar"
        disabled={!artifact.complete}
        onClick={asFile}
      >
        <DownloadIcon className="size-4" />
      </IconButton>
    )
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
      <DropdownMenuTrigger
        asChild
        disabled={!artifact.complete}
      >
        <IconButton label="Descargar">
          <DownloadIcon className="size-4" />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => printPage(artifactPage(artifact))}>
          PDF
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={asWord}>Word (.docx)</DropdownMenuItem>
        <DropdownMenuItem onSelect={asFile}>Markdown (.md)</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Botón de ícono de la barra (con su nombre para lectores de pantalla). */
function IconButton({
  label,
  className = "grid",
  ...props
}: ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`${className} size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40`}
      {...props}
    />
  )
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)

  function copy() {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <IconButton
      label={copied ? "Copiado" : "Copiar"}
      onClick={copy}
    >
      {copied ? (
        <CheckIcon className="size-4" />
      ) : (
        <CopyIcon className="size-4" />
      )}
    </IconButton>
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
