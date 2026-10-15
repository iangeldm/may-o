import {
  ShadowGit,
  isGitRepo,
  previewTurns,
  sendToRecycleBin,
  undoTurns
} from "@may-o/agent"
import { stat } from "node:fs/promises"
import path from "node:path"
import "server-only"
import { SITE } from "@/config/site"
import type { RewindPreview } from "../types"
import { VOICE_THREAD_ID } from "../types"
import { getThread, userDir, workStore } from "./local-store"
import { threadFolder } from "./worktrees"

/*
 * Volver a un mensaje y bifurcar (como Claude Code y OpenCode). Volver quita
 * ese mensaje tuyo y todo lo que vino después y, si se pide, deja los
 * archivos como estaban antes de ese turno: en un repo de git con la foto del
 * turno (shadow git, queda en Actividad para «Rehacer»); sin git, deshaciendo
 * los puntos de restauración de esos turnos. Bifurcar copia la conversación
 * hasta una respuesta en una nueva; los archivos no cambian.
 */

/** El id del punto de restauración de un turno (el de tu mensaje). */
export function turnIdOf(messageId: string) {
  return messageId.replace(/[^a-z0-9-]/gi, "-")
}

/** Qué pasaría al volver a `messageId` (un mensaje tuyo). */
export async function previewRewind(
  userId: string,
  threadId: string,
  messageId: string
): Promise<RewindPreview | { error: string }> {
  const target = await locate(userId, threadId, messageId)
  if ("error" in target) return target
  const { removed, folder } = target
  const base = { messages: removed.length }

  if (folder && isGitRepo(folder)) {
    const snapshot = firstSnapshot(userId, threadId, removed)
    if (!snapshot) return { ...base, mode: "none", changes: [], notes: [] }
    const shadow = new ShadowGit(workStore(userId).dataDir, folder)
    const now = await shadow.snapshot()
    const files = await shadow.changed(snapshot.hash, now.hash)
    return {
      ...base,
      mode: "git",
      changes: files,
      notes: snapshot.skipped
        ? ["Lo que cambió en ese primer turno no tiene foto: queda como está."]
        : []
    }
  }
  const preview = await previewTurns(
    checkpoints(userId, threadId),
    turnIds(removed)
  )
  return preview
    ? { ...base, mode: "checkpoints", ...preview }
    : { ...base, mode: "none", changes: [], notes: [] }
}

/**
 * Vuelve a `messageId`: primero los archivos (si se pidió y falla, la
 * conversación no se toca), luego la historia. Devuelve el texto del mensaje
 * para ponerlo otra vez en el cuadro de texto.
 */
export async function rewindThread(
  userId: string,
  threadId: string,
  messageId: string,
  withFiles: boolean
): Promise<{ text: string; restored: number } | { error: string }> {
  const target = await locate(userId, threadId, messageId)
  if ("error" in target) return target
  const { removed, folder, text } = target
  const store = workStore(userId)
  let restored = 0

  if (withFiles && folder && isGitRepo(folder)) {
    const snapshot = firstSnapshot(userId, threadId, removed)
    if (snapshot) {
      const { undo, files } = await new ShadowGit(
        store.dataDir,
        folder
      ).restore(snapshot.hash)
      restored = files.length
      // En Actividad, como «Volver aquí»: se puede rehacer.
      store.addEvent({
        threadId,
        turnId: turnIdOf(messageId),
        kind: "revert",
        detail: JSON.stringify({ snapshotId: snapshot.eventId, undo, files }),
        undoable: true
      })
    }
  } else if (withFiles) {
    const summary = await undoTurns(
      checkpoints(userId, threadId),
      turnIds(removed),
      discard
    )
    restored = summary?.changes.length ?? 0
  }

  store.removeFrom(threadId, messageId)
  store.addEvent({
    threadId,
    turnId: turnIdOf(messageId),
    kind: "rewind",
    detail: `Quitó ${removed.length} ${removed.length === 1 ? "mensaje" : "mensajes"}${withFiles ? " y volvió los archivos" : " (los archivos quedaron igual)"}`,
    undoable: false
  })
  return { text, restored }
}

/** Una conversación nueva con la historia hasta `messageId` (una respuesta). */
export async function forkThread(
  userId: string,
  threadId: string,
  messageId: string
): Promise<{ id: string } | { error: string }> {
  if (threadId === VOICE_THREAD_ID) {
    return { error: "La conversación de la voz no se bifurca." }
  }
  const thread = await getThread(userId, threadId)
  if (!thread?.projectId) return { error: "No encontramos la conversación." }
  const store = workStore(userId)
  if (store.countThreads() >= SITE.ai.work.maxThreads) {
    return { error: "Llegaste al máximo de conversaciones: borra alguna." }
  }
  const now = new Date().toISOString()
  const id = crypto.randomUUID()
  const copied = store.forkThread(threadId, messageId, {
    id,
    projectId: thread.projectId,
    title: `${thread.title} · bifurcación`.slice(0, 120),
    permissionMode: thread.permissionMode,
    pinned: false,
    profile: thread.profile,
    // Sigue en la misma carpeta (los archivos no cambian al bifurcar).
    worktree: thread.worktree,
    createdAt: now,
    updatedAt: now
  })
  if (copied === 0) return { error: "Ese mensaje ya no está." }
  store.addEvent({
    threadId: id,
    turnId: "fork",
    kind: "fork",
    detail: `Desde «${thread.title}»`,
    undoable: false
  })
  return { id }
}

// --- Piezas ---------------------------------------------------------------------

type Located =
  | {
      removed: { id: string; role: string }[]
      folder: string | null
      text: string
    }
  | { error: string }

/** El mensaje tuyo, lo que se quitaría desde él y la carpeta del proyecto. */
async function locate(
  userId: string,
  threadId: string,
  messageId: string
): Promise<Located> {
  const thread = await getThread(userId, threadId)
  if (!thread) return { error: "No encontramos la conversación." }
  const messages = workStore(userId).messages(threadId)
  const index = messages.findIndex((item) => item.id === messageId)
  const message = messages[index]
  if (!message || message.role !== "user") {
    return { error: "Solo se puede volver a un mensaje tuyo." }
  }
  const folder = await threadFolder(userId, threadId)
  const text = (message.parts as { type: string; text?: string }[])
    .filter((part) => part.type === "text")
    .map((part) => part.text ?? "")
    .join("\n")
  return { removed: messages.slice(index), folder, text }
}

/** Los turnos que se quitan: uno por cada mensaje tuyo. */
function turnIds(removed: { id: string; role: string }[]) {
  return removed
    .filter((message) => message.role === "user")
    .map((message) => turnIdOf(message.id))
}

/**
 * La foto del primer turno quitado que la tenga (la del estado justo antes de
 * él). `skipped`: el primero no tenía (sus cambios no se pueden volver).
 */
function firstSnapshot(
  userId: string,
  threadId: string,
  removed: { id: string; role: string }[]
) {
  const snapshots = workStore(userId)
    .events({ threadId, limit: 1000 })
    .filter((event) => event.kind === "snapshot")
  const turns = turnIds(removed)
  for (const [index, turn] of turns.entries()) {
    // La primera foto del turno (tras un permiso el turno sigue, sin foto nueva).
    const event = snapshots
      .filter((item) => item.turnId === turn)
      .sort((a, b) => a.id - b.id)[0]
    if (event) {
      return { hash: event.detail, eventId: event.id, skipped: index > 0 }
    }
  }
  return null
}

function checkpoints(userId: string, threadId: string) {
  return path.join(userDir(userId), "checkpoints", threadId)
}

/** Lo que el agente creó y hay que quitar va a la Papelera. */
async function discard(target: string) {
  const info = await stat(target)
  await sendToRecycleBin(target, info.isDirectory())
}
