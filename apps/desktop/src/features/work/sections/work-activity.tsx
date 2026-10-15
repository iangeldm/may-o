"use client"

import { type ReactNode, useState, useTransition } from "react"
import Link from "next/link"
import {
  CalendarClockIcon,
  FileIcon,
  FolderIcon,
  HistoryIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  RotateCwIcon,
  TerminalIcon,
  Trash2Icon,
  ZapIcon
} from "lucide-react"
import { PageBar } from "@/components/page-bar"
import { SITE } from "@/config/site"
import { useFrame } from "@/features/shell"
import { cn } from "@/libs/utils"
import { manageWorkJob } from "../actions/manage-work-job"
import { revertWorkSnapshot } from "../actions/revert-work-snapshot"
import { unrevertWorkSnapshot } from "../actions/unrevert-work-snapshot"
import type { WorkActivity, WorkActivityEvent, WorkJobSummary } from "../types"

const KIND_LABELS: Record<string, string> = {
  "file.create": "Creó",
  "file.write": "Reemplazó",
  "file.edit": "Editó",
  "file.move": "Movió",
  "file.copy": "Copió",
  "file.delete": "Envió a la Papelera",
  "folder.create": "Creó la carpeta",
  command: "Ejecutó",
  "process.kill": "Cerró",
  snapshot: "Foto del proyecto antes del turno",
  revert: "Volviste a antes de este turno",
  unrevert: "Regresaste lo revertido",
  rewind: "Volviste a un mensaje",
  fork: "Bifurcaste la conversación"
}

const DELIVER_LABELS = {
  notify: "Notificación",
  voice: "En voz",
  none: "Sin aviso"
} as const

/**
 * /actividad: lo que hizo May-O en los últimos días (archivos, comandos y
 * fotos del proyecto para volver atrás) y los trabajos programados.
 */
export function WorkActivityScreen({ activity }: { activity: WorkActivity }) {
  const frame = useFrame()
  return (
    <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
      <PageBar
        onOpenSidebar={frame.openSidebar}
        title="Actividad"
      />
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-4 pt-4 pb-12 md:pt-8">
        <header>
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
            Actividad
          </h1>
          <p className="mt-2 text-muted-foreground">
            Lo que hizo May-O en este equipo los últimos 7 días y lo que hace
            sola.
          </p>
        </header>
        <JobsSection jobs={activity.jobs} />
        <TimelineSection events={activity.events} />
      </div>
    </main>
  )
}

function JobsSection({ jobs }: { jobs: WorkJobSummary[] }) {
  const [pending, start] = useTransition()
  const [error, setError] = useState("")
  const act = (id: string, action: Parameters<typeof manageWorkJob>[1]) =>
    start(async () => {
      const result = await manageWorkJob(id, action)
      setError(result.error ?? "")
    })

  return (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-center gap-2 text-sm font-medium">
        <CalendarClockIcon className="size-4" />
        Trabajos programados
      </h2>
      {jobs.length === 0 ? (
        <p className="rounded-xl bg-sidebar p-4 text-sm text-muted-foreground">
          Ninguno todavía. Pídeselo a May-O: «cada lunes a las 8 resúmeme mis
          correos» o «avísame si baja el precio de…».
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {jobs.map((job) => (
            <li
              key={job.id}
              className={cn(
                "flex flex-wrap items-center gap-3 rounded-xl bg-sidebar p-4",
                !job.enabled && "opacity-60"
              )}
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{job.title}</p>
                <p className="text-xs text-muted-foreground">
                  {job.when} · {DELIVER_LABELS[job.deliver]}
                  {job.nextRun &&
                    job.enabled &&
                    ` · próxima: ${new Date(job.nextRun).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })}`}
                  {job.lastStatus &&
                    ` · última: ${statusLabel(job.lastStatus)}`}
                </p>
              </div>
              {job.threadId && (
                <Link
                  href={`${SITE.routes.work}/${job.threadId}`}
                  className="text-xs text-muted-foreground underline"
                >
                  Resultados
                </Link>
              )}
              <IconButton
                label="Correr ahora"
                disabled={pending}
                onClick={() => act(job.id, "run")}
              >
                <ZapIcon className="size-4" />
              </IconButton>
              <IconButton
                label={job.enabled ? "Pausar" : "Reanudar"}
                disabled={pending}
                onClick={() => act(job.id, job.enabled ? "pause" : "resume")}
              >
                {job.enabled ? (
                  <PauseIcon className="size-4" />
                ) : (
                  <PlayIcon className="size-4" />
                )}
              </IconButton>
              <IconButton
                label="Borrar"
                disabled={pending}
                onClick={() => act(job.id, "delete")}
              >
                <Trash2Icon className="size-4" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </section>
  )
}

function TimelineSection({ events }: { events: WorkActivityEvent[] }) {
  const [pending, start] = useTransition()
  const [message, setMessage] = useState("")

  function revert(event: WorkActivityEvent) {
    start(async () => {
      const result =
        event.kind === "revert"
          ? await unrevertWorkSnapshot(event.id)
          : await revertWorkSnapshot(event.id)
      setMessage(
        result.error ??
          `Listo: ${result.files?.length ?? 0} archivo${result.files?.length === 1 ? "" : "s"} cambiado${result.files?.length === 1 ? "" : "s"}.`
      )
    })
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-center gap-2 text-sm font-medium">
        <HistoryIcon className="size-4" />
        Lo que hizo May-O
      </h2>
      {message && (
        <p
          role="status"
          className="text-sm text-muted-foreground"
        >
          {message}
        </p>
      )}
      {events.length === 0 ? (
        <p className="rounded-xl bg-sidebar p-4 text-sm text-muted-foreground">
          Nada en los últimos 7 días.
        </p>
      ) : (
        <ol className="flex flex-col gap-1">
          {events.map((event) => (
            <li
              key={event.id}
              className="flex items-start gap-3 rounded-lg px-3 py-2 hover:bg-muted/50"
            >
              <EventIcon kind={event.kind} />
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  {KIND_LABELS[event.kind] ?? event.kind}{" "}
                  {event.detail && (
                    <span className="font-mono text-xs break-all text-muted-foreground">
                      {event.detail}
                    </span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  <Link
                    href={`${SITE.routes.work}/${event.threadId}`}
                    className="underline"
                  >
                    {event.threadTitle}
                  </Link>{" "}
                  ·{" "}
                  {new Date(event.createdAt).toLocaleString("es-CO", {
                    dateStyle: "medium",
                    timeStyle: "short"
                  })}
                  {event.kind === "command" && " · no se puede deshacer"}
                </p>
              </div>
              {(event.kind === "snapshot" || event.kind === "revert") && (
                <button
                  type="button"
                  disabled={pending || event.reverted}
                  onClick={() => revert(event)}
                  className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-50"
                >
                  {event.kind === "revert" ? (
                    <>
                      <RotateCwIcon className="size-3.5" />
                      Rehacer
                    </>
                  ) : (
                    <>
                      <RotateCcwIcon className="size-3.5" />
                      {event.reverted ? "Revertido" : "Volver aquí"}
                    </>
                  )}
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

function EventIcon({ kind }: { kind: string }) {
  const Icon =
    kind === "command" || kind === "process.kill"
      ? TerminalIcon
      : kind.startsWith("folder")
        ? FolderIcon
        : kind === "snapshot" || kind === "revert" || kind === "unrevert"
          ? HistoryIcon
          : FileIcon
  return <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
}

function IconButton({
  label,
  disabled,
  onClick,
  children
}: {
  label: string
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
    >
      {children}
    </button>
  )
}

function statusLabel(status: string) {
  if (status === "ok") return "avisó"
  if (status === "silent") return "nada nuevo"
  if (status === "error") return "falló"
  return status
}
