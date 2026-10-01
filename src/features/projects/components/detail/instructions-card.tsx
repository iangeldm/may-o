"use client"

import { useActionState, useState } from "react"
import { PencilIcon } from "lucide-react"
import { DialogButton } from "@/components/dialog-button"
import { FormMessage } from "@/components/form/form-message"
import { SubmitButton } from "@/components/form/submit-button"
import { SITE } from "@/config/site"
import { type ActionResult } from "@/types/action-result"
import { updateProject } from "../../actions/update-project"
import { PanelCard } from "./panel-card"

/** Instrucciones del proyecto: se leen aquí y se editan en el mismo lugar. */
export function InstructionsCard({
  projectId,
  instructions
}: {
  projectId: string
  instructions: string
}) {
  const [editing, setEditing] = useState(false)
  const [result, formAction] = useActionState(
    async (previous: ActionResult, formData: FormData) => {
      const next = await updateProject(projectId, previous, formData)
      if (!next.error) setEditing(false)
      return next
    },
    {}
  )

  return (
    <PanelCard
      title="Instrucciones"
      aside={
        !editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label="Editar instrucciones"
            className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <PencilIcon className="size-3.5" />
          </button>
        )
      }
    >
      {editing ? (
        <form
          action={formAction}
          className="flex flex-col gap-3"
        >
          <textarea
            name="instructions"
            defaultValue={result.fields?.instructions ?? instructions}
            aria-label="Instrucciones del proyecto"
            placeholder="Ej: Responde como tutor de cálculo, con ejemplos paso a paso."
            maxLength={SITE.limits.projects.instructionsLength}
            rows={8}
            autoFocus
            className="w-full resize-y rounded-lg bg-sidebar px-3 py-2.5 text-sm leading-relaxed outline-none placeholder:text-muted-foreground focus:bg-muted"
          />
          <FormMessage result={result} />
          <div className="flex justify-end gap-2">
            <DialogButton onClick={() => setEditing(false)}>
              Cancelar
            </DialogButton>
            <SubmitButton className="h-9">Guardar</SubmitButton>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="w-full text-left text-sm leading-relaxed text-muted-foreground transition-colors hover:text-foreground"
        >
          {instructions ? (
            <span className="line-clamp-6 whitespace-pre-wrap">
              {instructions}
            </span>
          ) : (
            `Dile a ${SITE.brand.name} cómo trabajar en este proyecto: tono, formato, reglas…`
          )}
        </button>
      )}
    </PanelCard>
  )
}
