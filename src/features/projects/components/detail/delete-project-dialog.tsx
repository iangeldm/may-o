"use client"

import { useState } from "react"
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
  const [error, setError] = useState("")
  const [deleting, setDeleting] = useState(false)

  async function confirm() {
    setDeleting(true)
    const result = await deleteProject(projectId)
    setDeleting(false)
    if (result.error) return setError(result.error)
    router.push(SITE.routes.projects)
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="¿Eliminar proyecto?"
      confirmLabel="Eliminar"
      onConfirm={confirm}
      busy={deleting}
      error={error}
    >
      “{name}”, sus documentos y su memoria se borrarán para siempre. Sus
      conversaciones se conservan fuera del proyecto.
    </ConfirmDialog>
  )
}
