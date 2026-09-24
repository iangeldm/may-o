"use client"

import { useState } from "react"
import { EllipsisIcon, PencilIcon, Trash2Icon } from "lucide-react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { RenameDialog } from "@/components/rename-dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu"
import { SITE } from "@/config/site"

/** Menú "⋯" de un proyecto en el sidebar: Renombrar y Eliminar. */
export function ProjectMenu({
  name,
  onRename,
  onDelete
}: {
  name: string
  /** Devuelven el error, si hubo. */
  onRename: (name: string) => Promise<string | undefined>
  onDelete: () => Promise<string | undefined>
}) {
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null)
  const [error, setError] = useState("")
  const [deleting, setDeleting] = useState(false)

  async function remove() {
    setDeleting(true)
    const failure = await onDelete()
    setDeleting(false)
    if (failure) return setError(failure)
    setDialog(null)
  }

  function close() {
    setError("")
    setDialog(null)
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Opciones del proyecto “${name}”`}
          className="grid size-6 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground aria-expanded:bg-background aria-expanded:text-foreground"
        >
          <EllipsisIcon className="size-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="w-44 rounded-xl p-1"
        >
          <DropdownMenuItem onSelect={() => setDialog("rename")}>
            <PencilIcon />
            Renombrar
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setDialog("delete")}
          >
            <Trash2Icon />
            Eliminar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <RenameDialog
        open={dialog === "rename"}
        onOpenChange={(open) => !open && close()}
        title="Renombrar proyecto"
        label="Nombre del proyecto"
        value={name}
        maxLength={SITE.limits.projects.nameLength}
        onSave={onRename}
      />

      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(open) => !open && close()}
        title="¿Eliminar proyecto?"
        confirmLabel="Eliminar"
        onConfirm={remove}
        busy={deleting}
        error={error}
      >
        “{name}”, sus documentos y su memoria se borrarán para siempre. Sus
        conversaciones se conservan fuera del proyecto.
      </ConfirmDialog>
    </>
  )
}
