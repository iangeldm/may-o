"use client"

import { useEffect, useState } from "react"
import { ChevronRightIcon, Undo2Icon } from "lucide-react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { cn } from "@/libs/utils"
import { getWorkFileDiff } from "../actions/get-work-file-diff"
import type {
  ReviewDiff,
  ReviewFile as ReviewFileData,
  WorkPlace
} from "../types"

interface ReviewFileProps {
  place: WorkPlace
  file: ReviewFileData
  open: boolean
  onToggle: () => void
  /** Sube con cada lectura de los cambios: el diff abierto se recarga. */
  version: number
  onRevertHunk: (file: string, hunkId: string) => Promise<void>
  onRevertFile: (file: string) => Promise<string | undefined>
}

export const STATUS_MARKS: Record<
  ReviewFileData["status"],
  { letter: string; label: string; tone: string }
> = {
  modified: { letter: "M", label: "Modificado", tone: "text-warning" },
  added: { letter: "A", label: "Agregado", tone: "text-success" },
  untracked: { letter: "N", label: "Nuevo", tone: "text-success" },
  deleted: { letter: "D", label: "Borrado", tone: "text-destructive" },
  renamed: { letter: "R", label: "Renombrado", tone: "text-info" },
  conflict: { letter: "!", label: "En conflicto", tone: "text-destructive" }
}

/**
 * Un archivo cambiado: su fila (estado, ruta, +/−, revertir entero) y, al
 * abrirlo, su diff por bloques con números de línea y «Revertir» en cada uno.
 */
export function ReviewFile({
  place,
  file,
  open,
  onToggle,
  version,
  onRevertHunk,
  onRevertFile
}: ReviewFileProps) {
  const [diff, setDiff] = useState<ReviewDiff | { error: string } | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [busyHunk, setBusyHunk] = useState<string | null>(null)
  const mark = STATUS_MARKS[file.status]
  const slash = file.path.lastIndexOf("/")
  const dir = slash >= 0 ? file.path.slice(0, slash + 1) : ""
  const name = file.path.slice(slash + 1)

  useEffect(() => {
    if (!open) return
    let alive = true
    void getWorkFileDiff(place, file.path).then(
      (next) => alive && setDiff(next)
    )
    return () => {
      alive = false
    }
  }, [open, place, file.path, version])

  return (
    <li>
      <div className="group flex items-center gap-1 rounded-xl pr-1 hover:bg-muted">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-2 py-1.5 pl-2 text-left text-sm"
        >
          <ChevronRightIcon
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground transition-transform",
              open && "rotate-90"
            )}
          />
          <span
            title={mark.label}
            className={cn("w-3 shrink-0 text-xs font-semibold", mark.tone)}
          >
            {mark.letter}
          </span>
          <span className="min-w-0 truncate">
            <span className="text-muted-foreground">{dir}</span>
            <span className="font-medium">{name}</span>
            {file.from && (
              <span className="text-muted-foreground"> ← {file.from}</span>
            )}
          </span>
          <span className="ml-auto flex shrink-0 gap-1.5 text-xs tabular-nums">
            {file.additions !== null && file.additions > 0 && (
              <span className="text-success">+{file.additions}</span>
            )}
            {file.deletions !== null && file.deletions > 0 && (
              <span className="text-destructive">−{file.deletions}</span>
            )}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          aria-label={`Revertir ${file.path}`}
          title="Revertir el archivo"
          className="rounded-[9px] p-1.5 text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-background hover:text-foreground focus-visible:opacity-100"
        >
          <Undo2Icon className="size-3.5" />
        </button>
      </div>

      {open && (
        <div className="mt-1 mb-3 ml-2">
          {!diff ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">Cargando…</p>
          ) : "error" in diff ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">
              {diff.error}
            </p>
          ) : diff.binary ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">
              Archivo binario: no hay diff para mostrar.
            </p>
          ) : diff.hunks.length === 0 ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">
              Sin cambios de contenido (solo se renombró o cambió de permisos).
            </p>
          ) : (
            <div className="space-y-2">
              {diff.hunks.map((hunk, index) => (
                <HunkView
                  key={hunk.id}
                  header={hunk.header}
                  lines={hunk.lines}
                  label={`Bloque ${index + 1} de ${diff.hunks.length}`}
                  // Un archivo nuevo o renombrado se revierte entero.
                  canRevert={
                    file.status !== "untracked" && file.status !== "renamed"
                  }
                  busy={busyHunk === hunk.id}
                  onRevert={async () => {
                    setBusyHunk(hunk.id)
                    await onRevertHunk(file.path, hunk.id)
                    setBusyHunk(null)
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`¿Revertir ${name}?`}
        confirmLabel="Revertir"
        onConfirm={() => onRevertFile(file.path)}
      >
        {file.status === "untracked" || file.status === "added"
          ? "Es un archivo nuevo: va a la Papelera (de ahí lo puedes recuperar)."
          : "Vuelve a como estaba en el último commit. Lo que cambió en él se pierde."}
      </ConfirmDialog>
    </li>
  )
}

interface HunkViewProps {
  header: string
  lines: string[]
  label: string
  canRevert: boolean
  busy: boolean
  onRevert: () => void
}

/** Un bloque: sus líneas con el número de antes y el de ahora. */
function HunkView({
  header,
  lines,
  label,
  canRevert,
  busy,
  onRevert
}: HunkViewProps) {
  const start = /@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(header)
  let oldLine = Number(start?.[1] ?? 1)
  let newLine = Number(start?.[2] ?? 1)
  const rows = lines.map((line) => {
    const kind = line[0]
    if (kind === "\\") return { kind, text: line, old: "", next: "" }
    const row = {
      kind,
      text: line.slice(1),
      old: kind === "+" ? "" : String(oldLine),
      next: kind === "-" ? "" : String(newLine)
    }
    if (kind !== "+") oldLine++
    if (kind !== "-") newLine++
    return row
  })

  return (
    <section
      aria-label={label}
      className="overflow-hidden rounded-xl bg-background"
    >
      <div className="flex h-8 items-center justify-between gap-2 px-3 text-xs text-muted-foreground">
        <span>{label}</span>
        {canRevert && (
          <button
            type="button"
            onClick={onRevert}
            disabled={busy}
            className="flex items-center gap-1 rounded-[9px] px-2 py-1 font-medium transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            <Undo2Icon className="size-3.5" />
            {busy ? "Revirtiendo…" : "Revertir"}
          </button>
        )}
      </div>
      <div className="max-h-96 overflow-auto pb-1 font-mono text-xs leading-5">
        {rows.map((row, index) => (
          <div
            key={index}
            className={cn(
              "flex min-w-max",
              row.kind === "+" && "bg-success/8 text-success",
              row.kind === "-" && "bg-destructive/8 text-destructive",
              row.kind === "\\" && "text-muted-foreground italic"
            )}
          >
            <span className="w-10 shrink-0 pr-2 text-right text-muted-foreground/70 tabular-nums select-none">
              {row.old}
            </span>
            <span className="w-10 shrink-0 pr-2 text-right text-muted-foreground/70 tabular-nums select-none">
              {row.next}
            </span>
            <span className="w-4 shrink-0 text-center select-none">
              {row.kind === "\\" ? "" : row.kind === " " ? "" : row.kind}
            </span>
            <span className="pr-4 whitespace-pre">{row.text || " "}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
