"use client"

import { useActionState } from "react"
import { Field } from "@/components/form/field"
import { FormMessage } from "@/components/form/form-message"
import { SubmitButton } from "@/components/form/submit-button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from "@/components/ui/dialog"
import { SITE } from "@/config/site"
import { type ActionResult } from "@/types/action-result"
import { updateProject } from "../../actions/update-project"

interface EditProjectDialogProps {
  projectId: string
  name: string
  description: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Cuadro para cambiar el nombre y la descripción del proyecto. */
export function EditProjectDialog({
  projectId,
  name,
  description,
  open,
  onOpenChange
}: EditProjectDialogProps) {
  const [result, formAction] = useActionState(
    async (previous: ActionResult, formData: FormData) => {
      const next = await updateProject(projectId, previous, formData)
      if (!next.error) onOpenChange(false)
      return next
    },
    {}
  )

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="gap-0 rounded-2xl p-6 sm:max-w-md">
        <DialogTitle className="font-heading text-lg font-semibold">
          Editar proyecto
        </DialogTitle>
        <DialogDescription className="sr-only">
          Cambia el nombre y la descripción del proyecto.
        </DialogDescription>

        <form
          action={formAction}
          className="mt-5 flex flex-col gap-4"
        >
          <Field
            label="Nombre"
            name="name"
            defaultValue={result.fields?.name ?? name}
            maxLength={SITE.limits.projects.nameLength}
            required
          />
          <Field
            label="Descripción"
            name="description"
            defaultValue={result.fields?.description ?? description}
            placeholder="¿De qué trata?"
            maxLength={SITE.limits.projects.descriptionLength}
          />
          {result.error && <FormMessage result={result} />}
          <div className="flex justify-end">
            <SubmitButton>Guardar</SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
