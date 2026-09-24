"use client"

import { type DragEvent, useRef, useState } from "react"
import {
  CircleAlertIcon,
  FileTextIcon,
  LoaderCircleIcon,
  PlusIcon,
  UploadIcon,
  XIcon
} from "lucide-react"
import { SITE } from "@/config/site"
import { formatBytes } from "@/libs/format"
import { useProjectFiles } from "../../hooks/use-project-files"
import { ACCEPTED_EXTENSIONS } from "../../libs/file-types"
import type { ProjectFile } from "../../types"
import { PanelCard } from "./panel-card"

/**
 * Documentos del proyecto: arrastrar y soltar o elegir, con el estado de
 * lectura de cada uno. La IA busca en ellos y los cita al responder.
 */
export function FilesCard({
  projectId,
  initialFiles
}: {
  projectId: string
  initialFiles: ProjectFile[]
}) {
  const { files, uploading, errors, upload, remove } = useProjectFiles(
    projectId,
    initialFiles
  )
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const { filesPerProject, fileSizeMb } = SITE.limits.projects

  function onDrop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    upload([...event.dataTransfer.files])
  }

  return (
    <PanelCard
      title="Documentos"
      aside={
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          aria-label="Subir documentos"
          className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <PlusIcon className="size-4" />
        </button>
      }
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPTED_EXTENSIONS}
        className="hidden"
        onChange={(event) => {
          upload([...(event.target.files ?? [])])
          event.target.value = ""
        }}
      />

      <div
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`rounded-xl transition-colors ${dragging ? "bg-muted" : ""}`}
      >
        {files.length === 0 && uploading.length === 0 ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex w-full flex-col items-center gap-2 rounded-xl bg-sidebar px-4 py-6 text-center text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <UploadIcon className="size-5" />
            <span>
              Arrastra PDF, Markdown, CSV o código.
              <br />
              Hasta {filesPerProject} archivos de {fileSizeMb} MB.
            </span>
          </button>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {files.map((file) => (
              <FileRow
                key={file.id}
                file={file}
                onRemove={() => remove(file.id)}
              />
            ))}
            {uploading.map((name) => (
              <li
                key={name}
                className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm text-muted-foreground"
              >
                <LoaderCircleIcon className="size-4 shrink-0 animate-spin" />
                <span className="truncate">{name}</span>
                <span className="ml-auto shrink-0 text-xs">Subiendo…</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {errors.map((error) => (
        <p
          key={error}
          role="alert"
          className="mt-2 flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
        >
          <CircleAlertIcon className="mt-px size-3.5 shrink-0" />
          {error}
        </p>
      ))}
    </PanelCard>
  )
}

/** Un documento: nombre, tamaño o estado, y el botón para quitarlo. */
function FileRow({
  file,
  onRemove
}: {
  file: ProjectFile
  onRemove: () => void
}) {
  return (
    <li className="group flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm hover:bg-muted">
      <StatusIcon status={file.status} />
      <span
        className="min-w-0 flex-1 truncate"
        title={file.error ?? file.name}
      >
        {file.name}
      </span>
      <span
        className={`shrink-0 text-xs ${file.status === "error" ? "text-destructive" : "text-muted-foreground"}`}
      >
        {fileDetail(file)}
      </span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Quitar ${file.name}`}
        className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-background hover:text-foreground md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
      >
        <XIcon className="size-3.5" />
      </button>
    </li>
  )
}

function StatusIcon({ status }: { status: ProjectFile["status"] }) {
  if (status === "processing") {
    return (
      <LoaderCircleIcon className="size-4 shrink-0 animate-spin text-muted-foreground" />
    )
  }
  if (status === "error") {
    return <CircleAlertIcon className="size-4 shrink-0 text-destructive" />
  }
  return <FileTextIcon className="size-4 shrink-0 text-muted-foreground" />
}

function fileDetail(file: ProjectFile): string {
  if (file.status === "processing") return "Leyendo…"
  if (file.status === "error") return "No se pudo leer"
  return formatBytes(file.size)
}
