"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ClockIcon,
  GlobeIcon,
  LockIcon,
  PencilIcon,
  SendIcon,
  Trash2Icon,
  XCircleIcon
} from "lucide-react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { SITE } from "@/config/site"
import { deletePlugin } from "../actions/delete-plugin"
import { submitPlugin } from "../actions/submit-plugin"
import type { PluginDetail, PluginStatus } from "../types"

const STATES: Record<
  PluginStatus,
  { icon: typeof LockIcon; title: string; text: string }
> = {
  draft: {
    icon: LockIcon,
    title: "Privada",
    text: "Solo tú la ves y ya funciona en tu cuenta. Publícala para que otros la instalen."
  },
  pending: {
    icon: ClockIcon,
    title: "En revisión",
    text: "Un administrador la está revisando. Te avisamos aquí cuando se publique."
  },
  published: {
    icon: GlobeIcon,
    title: "Publicada",
    text: "Está en Explorar para todos. Si la editas, vuelve a privada hasta que la publiques de nuevo."
  },
  rejected: {
    icon: XCircleIcon,
    title: "Rechazada",
    text: "Corrígela con la nota de revisión y envíala de nuevo."
  }
}

/**
 * Para el autor de un plugin: en qué estado está, la nota de revisión y las
 * acciones (editar, publicar y eliminar).
 */
export function AuthorPanel({ plugin }: { plugin: PluginDetail }) {
  const router = useRouter()
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState({ text: "", error: false })
  const state = STATES[plugin.status]
  const canPublish = plugin.status === "draft" || plugin.status === "rejected"

  async function publish() {
    setBusy(true)
    const result = await submitPlugin(plugin.id)
    setBusy(false)
    setFeedback({
      text: result.error ?? result.message ?? "",
      error: Boolean(result.error)
    })
  }

  async function remove() {
    setBusy(true)
    const result = await deletePlugin(plugin.id)
    setBusy(false)
    if (result.error) return setFeedback({ text: result.error, error: true })
    router.push(SITE.routes.extensions)
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-sidebar p-4 sm:flex-row sm:items-center">
      <state.icon className="size-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{state.title}</p>
        <p className="text-sm text-muted-foreground">{state.text}</p>
        {plugin.status === "rejected" && plugin.reviewNote && (
          <p className="mt-2 rounded-lg bg-warning/12 px-3 py-2 text-sm text-warning">
            Nota de revisión: {plugin.reviewNote}
          </p>
        )}
        {feedback.text && (
          <p
            className={`mt-2 text-sm ${feedback.error ? "text-destructive" : "text-success"}`}
          >
            {feedback.text}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setDeleting(true)}
          disabled={busy}
          aria-label="Eliminar extensión"
          title="Eliminar extensión"
          className="grid size-10 place-items-center rounded-lg bg-background text-muted-foreground transition-colors hover:text-destructive"
        >
          <Trash2Icon className="size-4" />
        </button>
        <Link
          href={`${SITE.routes.extensions}/${plugin.slug}/edit`}
          className="flex h-10 items-center gap-2 rounded-lg bg-background px-4 text-sm font-medium transition-colors hover:bg-muted"
        >
          <PencilIcon className="size-4" />
          Editar
        </Link>
        {canPublish && (
          <button
            type="button"
            onClick={publish}
            disabled={busy}
            className="flex h-10 items-center gap-2 rounded-lg bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-85 disabled:opacity-60"
          >
            <SendIcon className="size-4" />
            {plugin.status === "rejected" ? "Enviar de nuevo" : "Publicar"}
          </button>
        )}
      </div>

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="¿Eliminar extensión?"
        confirmLabel="Eliminar"
        onConfirm={remove}
        busy={busy}
      >
        “{plugin.name}” se borra con sus skills y conexiones, también de las
        cuentas que lo instalaron.
      </ConfirmDialog>
    </section>
  )
}
