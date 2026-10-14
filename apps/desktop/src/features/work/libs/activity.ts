import { ShadowGit, listJobs } from "@may-o/agent"
import "server-only"
import type { WorkActivity } from "../types"
import { getProject, getThread, workStore } from "./local-store"

/*
 * La página Actividad: lo que hizo el agente (archivos, comandos, fotos del
 * repo para volver atrás) y los trabajos programados. Todo de este equipo.
 */

const DAYS = 7

export async function readActivity(userId: string): Promise<WorkActivity> {
  const store = workStore(userId)
  const since = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000).toISOString()
  const events = store.events({ since, limit: 400 })
  const titles = new Map(
    store.threads().map((thread) => [thread.id, thread.title])
  )
  const reverted = new Set(
    events
      .filter((event) => event.kind === "revert")
      .map((event) => parseRevert(event.detail)?.snapshotId)
  )
  return {
    events: events.map((event) => ({
      id: event.id,
      threadId: event.threadId,
      threadTitle: titles.get(event.threadId) ?? event.threadId,
      turnId: event.turnId,
      kind: event.kind,
      detail:
        event.kind === "revert" || event.kind === "unrevert"
          ? (parseRevert(event.detail)?.files ?? []).join(", ")
          : event.kind === "snapshot"
            ? ""
            : event.detail,
      undoable: event.undoable,
      createdAt: event.createdAt,
      reverted: reverted.has(event.id)
    })),
    jobs: listJobs(store).map((job) => ({
      id: job.id,
      title: job.title,
      when: job.schedule.label,
      enabled: job.enabled,
      nextRun: job.nextRun,
      lastRun: job.lastRun,
      lastStatus: job.lastStatus,
      deliver: job.deliver,
      threadId: job.threadId
    }))
  }
}

/**
 * Vuelve la carpeta del proyecto a la foto de antes de ese turno (shadow
 * git). Guarda cómo estaba para poder regresar.
 */
export async function revertSnapshot(userId: string, eventId: number) {
  const store = workStore(userId)
  const event = store
    .events({ limit: 1000 })
    .find((item) => item.id === eventId)
  if (!event || event.kind !== "snapshot")
    return { error: "No encontré ese punto." }
  const folder = await threadFolder(userId, event.threadId)
  if (!folder) return { error: "Esa conversación ya no tiene carpeta." }
  const { undo, files } = await new ShadowGit(store.dataDir, folder).restore(
    event.detail
  )
  store.addEvent({
    threadId: event.threadId,
    turnId: event.turnId,
    kind: "revert",
    detail: JSON.stringify({ snapshotId: event.id, undo, files }),
    undoable: true
  })
  return { files }
}

/** Regresa lo que se revirtió (la foto de justo antes de revertir). */
export async function unrevertSnapshot(userId: string, eventId: number) {
  const store = workStore(userId)
  const event = store
    .events({ limit: 1000 })
    .find((item) => item.id === eventId)
  const data = event?.kind === "revert" ? parseRevert(event.detail) : null
  if (!event || !data) return { error: "No encontré esa reversión." }
  const folder = await threadFolder(userId, event.threadId)
  if (!folder) return { error: "Esa conversación ya no tiene carpeta." }
  const { files } = await new ShadowGit(store.dataDir, folder).restore(
    data.undo
  )
  store.addEvent({
    threadId: event.threadId,
    turnId: event.turnId,
    kind: "unrevert",
    detail: JSON.stringify({
      snapshotId: data.snapshotId,
      undo: data.undo,
      files
    }),
    undoable: false
  })
  return { files }
}

async function threadFolder(userId: string, threadId: string) {
  const thread = await getThread(userId, threadId)
  if (!thread?.projectId) return null
  return (await getProject(userId, thread.projectId))?.folder ?? null
}

function parseRevert(detail: string) {
  try {
    return JSON.parse(detail) as {
      snapshotId: number
      undo: string
      files: string[]
    }
  } catch {
    return null
  }
}
