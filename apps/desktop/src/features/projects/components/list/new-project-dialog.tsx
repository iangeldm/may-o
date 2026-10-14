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
import { createProject } from "../../actions/create-project"

/** Cuadro para crear un proyecto: nombre y descripción. Al crearlo abre su página. */
export function NewProjectDialog({
  open,
  onOpenChange
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [result, formAction] = useActionState(createProject, {})

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="gap-0 rounded-2xl p-6 sm:max-w-md">
        <DialogTitle className="font-heading text-lg font-semibold">
          Nuevo proyecto
        </DialogTitle>
        <DialogDescription className="mt-1 text-sm leading-relaxed">
          Agrupa conversaciones que comparten instrucciones, documentos y
          memoria.
        </DialogDescription>

        <form
          action={formAction}
          className="mt-5 flex flex-col gap-4"
        >
          <Field
            label="Nombre"
            name="name"
            defaultValue={result.fields?.name}
            placeholder="Ej: Tesis de grado"
            maxLength={SITE.limits.projects.nameLength}
            required
            autoFocus
          />
          <Field
            label="Descripción (opcional)"
            name="description"
            defaultValue={result.fields?.description}
            placeholder="¿De qué trata?"
            maxLength={SITE.limits.projects.descriptionLength}
          />
          <FormMessage result={result} />
          <div className="flex justify-end gap-2">
            <SubmitButton>Crear proyecto</SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
