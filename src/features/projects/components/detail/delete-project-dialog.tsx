"use client"

import { useRouter } from "next/navigation"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { SITE } from "@/config/site"
import { deleteProject } from "../../actions/delete-project"

interface DeleteProjectDialogProps {
  projectId: string
  name: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Confirmación para borrar el proyecto. Las conversaciones se conservan. */
export function DeleteProjectDialog({
  projectId,
  name,
  open,
  onOpenChange
}: DeleteProjectDialogProps) {
  const router = useRouter()
  async function confirm() {
    const result = await deleteProject(projectId)
    if (result.error) return result.error
    router.push(SITE.routes.projects)
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="¿Eliminar proyecto?"
      confirmLabel="Eliminar"
      onConfirm={confirm}
    >
      “{name}”, sus documentos y su memoria se borrarán para siempre. Sus
      conversaciones se conservan fuera del proyecto.
    </ConfirmDialog>
  )
}
