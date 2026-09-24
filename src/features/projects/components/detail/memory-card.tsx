"use client"

import { useActionState, useState } from "react"
import { BrainIcon, PencilIcon } from "lucide-react"
import { DialogButton } from "@/components/dialog-button"
import { FormMessage } from "@/components/form/form-message"
import { SubmitButton } from "@/components/form/submit-button"
import { SITE } from "@/config/site"
import { formatRelativeDate } from "@/libs/format"
import { type ActionResult } from "@/types/action-result"
import { updateProjectMemory } from "../../actions/update-project-memory"
import { PanelCard } from "./panel-card"

/**
 * Lo que May-O recuerda del proyecto. Se escribe sola al conversar y se
 * puede corregir o borrar a mano.
 */
export function MemoryCard({
  projectId,
  memory,
  updatedAt
}: {
  projectId: string
  memory: string
  updatedAt: string | null
}) {
  const [editing, setEditing] = useState(false)
  const [result, formAction] = useActionState(
    async (previous: ActionResult, formData: FormData) => {
      const next = await updateProjectMemory(projectId, previous, formData)
      if (!next.error) setEditing(false)
      return next
    },
    {}
  )

  return (
    <PanelCard
      title="Memoria"
      aside={
        !editing &&
        memory && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label="Editar memoria"
            className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <PencilIcon className="size-3.5" />
          </button>
        )
      }
    >
      {editing && (
        <form
          action={formAction}
          className="flex flex-col gap-3"
        >
          <textarea
            name="memory"
            defaultValue={result.fields?.memory ?? memory}
            aria-label="Memoria del proyecto"
            maxLength={SITE.limits.projects.memoryChars}
            rows={10}
            autoFocus
            className="w-full resize-y rounded-lg bg-sidebar px-3 py-2.5 font-mono text-xs leading-relaxed outline-none focus:bg-muted"
          />
          <p className="text-xs text-muted-foreground">
            Déjala vacía para que May-O olvide todo lo del proyecto.
          </p>
          <FormMessage result={result} />
          <div className="flex justify-end gap-2">
            <DialogButton onClick={() => setEditing(false)}>
              Cancelar
            </DialogButton>
            <SubmitButton className="h-9">Guardar</SubmitButton>
          </div>
        </form>
      )}

      {!editing && memory && (
        <>
          <p className="line-clamp-10 text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
            {memory}
          </p>
          {updatedAt && (
            <p className="mt-3 text-xs text-muted-foreground">
              Actualizada {formatRelativeDate(updatedAt)}
            </p>
          )}
        </>
      )}

      {!editing && !memory && (
        <div className="flex items-start gap-3 rounded-xl bg-sidebar p-3 text-sm leading-relaxed text-muted-foreground">
          <BrainIcon className="mt-0.5 size-4 shrink-0" />
          Cuando converses aquí, May-O anotará decisiones, datos y pendientes
          para tenerlos presentes en todos los chats del proyecto.
        </div>
      )}
    </PanelCard>
  )
}
