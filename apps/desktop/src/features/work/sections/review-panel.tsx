"use client"

import { useState } from "react"
import { GitCompareArrowsIcon, RefreshCwIcon, XIcon } from "lucide-react"
import { plural } from "@/libs/format"
import { cn } from "@/libs/utils"
import { ReviewFile } from "../components/review-file"
import { ReviewTree } from "../components/review-tree"
import { useReview } from "../hooks/use-review"
import type { WorkPlace } from "../types"

interface ReviewPanelProps {
  place: WorkPlace
  /** El agente está trabajando: al terminar, se actualiza solo. */
  busy: boolean
  onClose: () => void
}

/**
 * El panel de revisión de Work, a la derecha de la conversación: los cambios
 * sin commit del proyecto (diff por archivo, revertir un bloque o el archivo)
 * y el árbol del proyecto.
 */
export function ReviewPanel({ place, busy, onClose }: ReviewPanelProps) {
  const review = useReview(place, busy)
  const [tab, setTab] = useState<"changes" | "tree">("changes")
  const [open, setOpen] = useState<Set<string>>(new Set())
  const files = review.list?.files ?? []
  const additions = files.reduce((sum, file) => sum + (file.additions ?? 0), 0)
  const deletions = files.reduce((sum, file) => sum + (file.deletions ?? 0), 0)

  const toggle = (file: string) =>
    setOpen((current) => {
      const next = new Set(current)
      if (next.has(file)) next.delete(file)
      else next.add(file)
      return next
    })

  return (
    <aside
      data-review-panel
      aria-label="Revisión"
      className="fixed inset-0 z-40 flex flex-col bg-sidebar lg:static lg:z-auto lg:w-[min(50%,40rem)] lg:shrink-0"
    >
      <header className="window-drag window-inset-end flex h-14 shrink-0 items-center gap-2 px-3">
        <GitCompareArrowsIcon className="size-4 shrink-0 text-muted-foreground" />
        <h2 className="text-sm font-semibold">Revisión</h2>
        {files.length > 0 && (
          <span className="flex gap-1.5 text-xs font-medium tabular-nums">
            <span className="text-success">+{additions}</span>
            <span className="text-destructive">−{deletions}</span>
          </span>
        )}
        <button
          type="button"
          onClick={() => void review.refresh()}
          aria-label="Actualizar"
          title="Actualizar"
          className="ml-auto rounded-[9px] p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <RefreshCwIcon className="size-4" />
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar la revisión"
          className="rounded-[9px] p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <XIcon className="size-4" />
        </button>
      </header>

      <div
        role="tablist"
        className="mx-3 mb-2 flex w-fit shrink-0 rounded-lg bg-background p-0.5"
      >
        {(
          [
            ["changes", "Cambios"],
            ["tree", "Archivos"]
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
              tab === value
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {label}
            {value === "changes" && files.length > 0 && (
              <span className="ml-1 text-muted-foreground tabular-nums">
                {files.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {review.error && (
        <p
          role="alert"
          className="mx-3 mb-2 rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          {review.error}
        </p>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {review.list === undefined ? (
          <p className="p-4 text-sm text-muted-foreground">Cargando…</p>
        ) : review.list === null ? (
          <Empty
            title="Esta carpeta no usa git"
            detail="La revisión compara con el último commit. Inicia un repositorio (git init) para ver aquí lo que cambia; mientras, Deshacer revierte lo que hizo el agente."
          />
        ) : tab === "tree" ? (
          <ReviewTree
            place={place}
            changes={files}
            onOpenChange={(file) => {
              setOpen((current) => new Set(current).add(file))
              setTab("changes")
            }}
          />
        ) : files.length === 0 ? (
          <Empty
            title="Sin cambios"
            detail={
              review.list.initial
                ? "El repositorio no tiene commits ni archivos nuevos."
                : "Todo está como en el último commit."
            }
          />
        ) : (
          <div className="p-2">
            <p className="px-2 pb-2 text-xs text-muted-foreground">
              {plural(files.length, "archivo cambiado", "archivos cambiados")}{" "}
              desde el último commit
              {review.list.truncated && " (se muestran los primeros)"}
            </p>
            <ul>
              {files.map((file) => (
                <ReviewFile
                  key={file.path}
                  place={place}
                  file={file}
                  open={open.has(file.path)}
                  onToggle={() => toggle(file.path)}
                  version={review.version}
                  onRevertHunk={review.revertHunk}
                  onRevertFile={review.revertFile}
                />
              ))}
            </ul>
          </div>
        )}
      </div>
    </aside>
  )
}

function Empty({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="m-auto max-w-xs p-6 text-center">
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
    </div>
  )
}
