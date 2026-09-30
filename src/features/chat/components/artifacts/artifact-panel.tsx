"use client"

import { type ComponentProps, useEffect, useRef, useState } from "react"
import {
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  Maximize2Icon,
  Minimize2Icon,
  XIcon
} from "lucide-react"
import { CodeView } from "@/components/markdown"
import { type Artifact, artifactPage } from "../../libs/artifacts"
import { ARTIFACT_KINDS } from "./artifact-card"
import { DownloadMenu } from "./download-menu"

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
 * completa). Mientras la IA lo escribe se ve el código (la vista previa espera);
 * al terminar, la vista previa funcionando. Se puede ampliar sin recargar.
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
  const writing = !artifact.complete
  // La vista previa se abre sola al terminar: antes, el código a medias fallaría.
  const shown = writing ? "code" : tab
  const lines = artifact.content ? artifact.content.split("\n").length : 0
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
        {writing && lines > 0 && (
          <span className="hidden shrink-0 items-center gap-1.5 text-xs text-muted-foreground tabular-nums sm:flex">
            <span className="size-1.5 animate-pulse rounded-full bg-foreground" />
            Escribiendo · {lines} líneas
          </span>
        )}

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
              disabled={value === "preview" && writing}
              title={
                value === "preview" && writing
                  ? "Disponible al terminar de generar"
                  : undefined
              }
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
        {artifact.complete && (
          <DownloadMenu
            artifact={artifact}
            onError={setError}
          >
            <IconButton label="Descargar">
              <DownloadIcon className="size-4" />
            </IconButton>
          </DownloadMenu>
        )}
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
        {writing && !artifact.content.trim() ? (
          <Preparing title={artifact.title} />
        ) : writing ? (
          <WritingCode code={artifact.content} />
        ) : shown === "code" ? (
          <div className="min-h-0 flex-1 overflow-auto p-4">
            <CodeView
              code={artifact.content}
              language={artifact.type}
              isWriting={false}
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
 * El código mientras llega, como texto simple y siguiendo la última línea.
 * Sin colores a propósito: colorear todo el código en cada letra congelaba la
 * página con artefactos largos. Se colorea una vez, al terminar.
 */
function WritingCode({ code }: { code: string }) {
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const box = boxRef.current
    if (box) box.scrollTop = box.scrollHeight
  }, [code])

  return (
    <div
      ref={boxRef}
      className="min-h-0 flex-1 overflow-auto p-4"
    >
      <pre className="rounded-xl bg-sidebar p-4 font-mono text-xs leading-relaxed whitespace-pre text-foreground/80">
        {code}
        <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-foreground/60 align-middle" />
      </pre>
    </div>
  )
}

/** Antes de la primera línea: que se note que está trabajando (y cuánto lleva). */
function Preparing({ title }: { title: string }) {
  const seconds = useSeconds()

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 p-8 text-center">
      <div
        aria-hidden
        className="flex w-full max-w-xs flex-col gap-2.5"
      >
        {["w-2/3", "w-full", "w-5/6", "w-1/2"].map((width) => (
          <span
            key={width}
            className={`h-3 animate-pulse rounded-full bg-muted ${width}`}
          />
        ))}
      </div>
      <p
        role="status"
        className="text-sm text-muted-foreground"
      >
        Preparando «{title}»… <span className="tabular-nums">{seconds} s</span>
      </p>
    </div>
  )
}

/** Segundos desde que apareció. */
function useSeconds() {
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000)
    return () => clearInterval(timer)
  }, [])

  return seconds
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
