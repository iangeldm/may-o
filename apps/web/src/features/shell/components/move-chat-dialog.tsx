"use client"

import { useState } from "react"
import Link from "next/link"
import { CheckIcon, FolderIcon, FolderMinusIcon } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from "@/components/ui/dialog"
import { SITE } from "@/config/site"
import { getProjectList } from "@/features/chat/actions/get-project-list"
import { useActionData } from "@/hooks/use-action-data"

interface MoveChatDialogProps {
  /** El proyecto donde está ahora (`null` = fuera de proyectos). */
  projectId: string | null
  /** Mueve la conversación (como arrastrarla en el sidebar); devuelve el error. */
  onMove: (projectId: string | null) => Promise<string | undefined>
  onClose: () => void
}

/** Se monta solo al abrirlo: la lista de proyectos se pide en ese momento. */
export function MoveChatDialog({
  projectId,
  onMove,
  onClose
}: MoveChatDialogProps) {
  const { data: projects, failed } = useActionData(getProjectList)
  const [error, setError] = useState("")
  const [moving, setMoving] = useState(false)

  async function move(target: string | null) {
    setMoving(true)
    const failure = await onMove(target)
    setMoving(false)
    if (failure) return setError(failure)
    onClose()
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent className="gap-0 rounded-2xl p-6 sm:max-w-sm">
        <DialogTitle className="font-heading text-lg font-semibold">
          Mover a proyecto
        </DialogTitle>
        <DialogDescription className="mt-1 text-sm leading-relaxed">
          La conversación usará las instrucciones, los documentos y la memoria
          del proyecto.
        </DialogDescription>

        <ul className="mt-4 flex max-h-72 flex-col gap-0.5 overflow-y-auto">
          {projects?.map((project) => (
            <li key={project.id}>
              <button
                type="button"
                disabled={moving}
                onClick={() => move(project.id)}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted disabled:opacity-60"
              >
                <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">{project.name}</span>
                {project.id === projectId && (
                  <CheckIcon className="size-4 shrink-0" />
                )}
              </button>
            </li>
          ))}
          {projectId && (
            <li>
              <button
                type="button"
                disabled={moving}
                onClick={() => move(null)}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-60"
              >
                <FolderMinusIcon className="size-4 shrink-0" />
                Sacar del proyecto
              </button>
            </li>
          )}
        </ul>

        {projects?.length === 0 && (
          <p className="mt-2 text-sm text-muted-foreground">
            Aún no tienes proyectos.{" "}
            <Link
              href={SITE.routes.projects}
              className="font-medium text-foreground underline underline-offset-4"
            >
              Crea uno
            </Link>
            .
          </p>
        )}
        {!projects && !failed && (
          <p className="mt-2 text-sm text-muted-foreground">Cargando…</p>
        )}
        {(failed || error) && (
          <p className="mt-2 text-sm text-destructive">
            {error || "No pudimos cargar tus proyectos."}
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
