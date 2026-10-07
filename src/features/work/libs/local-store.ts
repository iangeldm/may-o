import { promises as fs } from "node:fs"
import path from "node:path"
import "server-only"
import { SITE } from "@/config/site"
import type { ChatMessage, PermissionMode } from "@/features/chat"
import {
  VOICE_THREAD_ID,
  type WorkIndex,
  type WorkProject,
  type WorkThread
} from "../types"

/*
 * Donde viven Work y la voz: archivos JSON en este equipo, nunca en la base
 * de datos. El servidor de Next corre en el PC de la persona (escritorio), así
 * que lee y escribe aquí directamente.
 *
 *   <userData>/work/<usuario>/index.json          proyectos y conversaciones
 *   <userData>/work/<usuario>/threads/<id>.json   los mensajes de cada una
 *   <userData>/work/<usuario>/voice-turns.jsonl   los turnos de voz (Pulso)
 *   <userData>/work/<usuario>/checkpoints/…       copias para deshacer
 *   <userData>/work/<usuario>/screens/…           capturas de pantalla
 */

const LIMITS = SITE.ai.work
const ID = /^[a-z0-9-]{1,64}$/i
const VOICE_TITLE = "Mayo · voz"

/** Solo en el escritorio (el servidor corre en el equipo de la persona). */
export function localWorkAvailable(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_LOCAL_MODELS === "true"
}

/** <userData>: Electron la pasa; en desarrollo, la de Electron por nombre. */
function userDataDir() {
  return (
    process.env.MAYO_USER_DATA ??
    path.join(
      process.env.APPDATA ?? path.join(process.env.HOME ?? ".", ".config"),
      "may-o-desktop"
    )
  )
}

/** La carpeta de esta persona (cada cuenta tiene la suya en el mismo equipo). */
export function userDir(userId: string) {
  if (!ID.test(userId)) throw new Error("Usuario no válido.")
  return path.join(userDataDir(), "work", userId)
}

/** Un id que viene de afuera (URL, petición): nada de rutas. */
export function isValidId(id: unknown): id is string {
  return typeof id === "string" && ID.test(id)
}

/**
 * El modo de permisos de una conversación nueva (Configuración → Escritorio).
 * Vive en <userData>/desktop.json, que escribe Electron.
 */
export async function defaultWorkPermission(): Promise<PermissionMode> {
  const settings = await readJson<{ workPermission?: unknown }>(
    path.join(userDataDir(), "desktop.json"),
    {}
  )
  return settings.workPermission === "auto" ? "auto" : "manual"
}

// --- Escritura ordenada y atómica ---------------------------------------------

const locks = new Map<string, Promise<unknown>>()

/** Una escritura a la vez por persona (dos pestañas no se pisan). */
function locked<T>(userId: string, work: () => Promise<T>): Promise<T> {
  const previous = locks.get(userId) ?? Promise.resolve()
  const next = previous.then(work, work)
  locks.set(
    userId,
    next.catch(() => {})
  )
  return next
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as T
  } catch {
    return fallback
  }
}

/** Escribe en un archivo aparte y lo renombra: nunca queda a medias. */
async function writeJson(file: string, value: unknown) {
  await fs.mkdir(path.dirname(file), { recursive: true })
  const temporary = `${file}.${process.pid}.tmp`
  await fs.writeFile(temporary, JSON.stringify(value), "utf8")
  await fs.rename(temporary, file)
}

const indexFile = (userId: string) => path.join(userDir(userId), "index.json")
const threadFile = (userId: string, id: string) =>
  path.join(userDir(userId), "threads", `${id}.json`)

// --- Proyectos y conversaciones ---------------------------------------------------

export async function readIndex(userId: string): Promise<WorkIndex> {
  const index = await readJson<WorkIndex>(indexFile(userId), {
    projects: [],
    threads: []
  })
  // Las más recientes primero (como el sidebar del chat).
  index.threads.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  return index
}

async function changeIndex<T>(
  userId: string,
  change: (index: WorkIndex) => T
): Promise<T> {
  return locked(userId, async () => {
    const index = await readJson<WorkIndex>(indexFile(userId), {
      projects: [],
      threads: []
    })
    const result = change(index)
    await writeJson(indexFile(userId), index)
    return result
  })
}

export async function getProject(
  userId: string,
  id: string
): Promise<WorkProject | null> {
  const { projects } = await readIndex(userId)
  return projects.find((project) => project.id === id) ?? null
}

export function createProject(
  userId: string,
  input: { name: string; folder: string }
): Promise<WorkProject | null> {
  return changeIndex(userId, (index) => {
    if (index.projects.length >= LIMITS.maxProjects) return null
    const project: WorkProject = {
      id: crypto.randomUUID(),
      name: input.name.trim().slice(0, LIMITS.projectNameLength),
      folder: input.folder,
      createdAt: new Date().toISOString()
    }
    index.projects.unshift(project)
    return project
  })
}

export function updateProject(
  userId: string,
  id: string,
  patch: Partial<Pick<WorkProject, "name" | "folder">>
): Promise<boolean> {
  return changeIndex(userId, (index) => {
    const project = index.projects.find((item) => item.id === id)
    if (!project) return false
    Object.assign(project, patch)
    return true
  })
}

/** Borra el proyecto y sus conversaciones (la carpeta del equipo no se toca). */
export async function deleteProject(userId: string, id: string) {
  const removed = await changeIndex(userId, (index) => {
    const threads = index.threads.filter((thread) => thread.projectId === id)
    index.projects = index.projects.filter((project) => project.id !== id)
    index.threads = index.threads.filter((thread) => thread.projectId !== id)
    return threads.map((thread) => thread.id)
  })
  await Promise.all(
    removed.map((threadId) => removeThreadFiles(userId, threadId))
  )
}

export async function getThread(
  userId: string,
  id: string
): Promise<WorkThread | null> {
  if (!isValidId(id)) return null
  const { threads } = await readIndex(userId)
  const thread = threads.find((item) => item.id === id) ?? null
  if (!thread && id === VOICE_THREAD_ID) return voiceThread()
  return thread
}

/** La de la voz existe siempre (se guarda con su primer mensaje). */
function voiceThread(): WorkThread {
  const now = new Date().toISOString()
  return {
    id: VOICE_THREAD_ID,
    projectId: null,
    title: VOICE_TITLE,
    permissionMode: "manual",
    pinned: false,
    createdAt: now,
    updatedAt: now
  }
}

/** Crea la conversación si no existe (`null` si el proyecto no es tuyo o no cabe). */
export function ensureThread(
  userId: string,
  input: {
    id: string
    projectId: string | null
    title: string
    permissionMode: PermissionMode
  }
): Promise<WorkThread | null> {
  return changeIndex(userId, (index) => {
    const existing = index.threads.find((thread) => thread.id === input.id)
    if (existing) return existing
    const voice = input.id === VOICE_THREAD_ID
    if (!voice && !index.projects.some((p) => p.id === input.projectId)) {
      return null
    }
    if (index.threads.length >= LIMITS.maxThreads) return null
    const thread = voice
      ? voiceThread()
      : {
          ...voiceThread(),
          id: input.id,
          projectId: input.projectId,
          title: input.title,
          permissionMode: input.permissionMode
        }
    index.threads.unshift(thread)
    return thread
  })
}

export function updateThread(
  userId: string,
  id: string,
  patch: Partial<Pick<WorkThread, "title" | "permissionMode" | "pinned">>
): Promise<boolean> {
  return changeIndex(userId, (index) => {
    const thread = index.threads.find((item) => item.id === id)
    if (!thread) return false
    Object.assign(thread, patch)
    return true
  })
}

export async function deleteThread(userId: string, id: string) {
  await changeIndex(userId, (index) => {
    index.threads = index.threads.filter((thread) => thread.id !== id)
  })
  await removeThreadFiles(userId, id)
}

async function removeThreadFiles(userId: string, id: string) {
  await fs.rm(threadFile(userId, id), { force: true })
  await fs.rm(path.join(userDir(userId), "checkpoints", id), {
    recursive: true,
    force: true
  })
}

// --- Mensajes -------------------------------------------------------------------

export function readMessages(
  userId: string,
  id: string
): Promise<ChatMessage[]> {
  return readJson<ChatMessage[]>(threadFile(userId, id), [])
}

/** Cambia los mensajes de una conversación y la sube en la lista. */
function changeMessages<T>(
  userId: string,
  id: string,
  change: (messages: ChatMessage[]) => T
): Promise<T> {
  return locked(userId, async () => {
    const messages = await readMessages(userId, id)
    const result = change(messages)
    await writeJson(threadFile(userId, id), messages)
    const index = await readJson<WorkIndex>(indexFile(userId), {
      projects: [],
      threads: []
    })
    const thread = index.threads.find((item) => item.id === id)
    if (thread) {
      thread.updatedAt = new Date().toISOString()
      await writeJson(indexFile(userId), index)
    }
    return result
  })
}

/** Guarda un mensaje (o lo reemplaza si ya existe, p. ej. tras un permiso). */
export function saveMessage(
  userId: string,
  id: string,
  message: ChatMessage
): Promise<void> {
  return changeMessages(userId, id, (messages) => {
    const at = messages.findIndex((item) => item.id === message.id)
    if (at >= 0) messages[at] = message
    else messages.push(message)
  })
}

/** Al regenerar: quita la última respuesta y la devuelve. */
export function removeLastAnswer(
  userId: string,
  id: string
): Promise<ChatMessage | null> {
  return changeMessages(userId, id, (messages) =>
    messages.at(-1)?.role === "assistant" ? (messages.pop() ?? null) : null
  )
}

/** Al editar: quita ese mensaje y todo lo que vino después. */
export function rewindMessages(
  userId: string,
  id: string,
  messageId: string
): Promise<void> {
  return changeMessages(userId, id, (messages) => {
    const at = messages.findIndex((item) => item.id === messageId)
    if (at >= 0) messages.splice(at)
  })
}

// --- Turnos de voz (Pulso) ----------------------------------------------------

const turnsFile = (userId: string) =>
  path.join(userDir(userId), "voice-turns.jsonl")

export function appendVoiceTurn(userId: string, turn: object): Promise<void> {
  return locked(userId, async () => {
    await fs.mkdir(userDir(userId), { recursive: true })
    await fs.appendFile(turnsFile(userId), `${JSON.stringify(turn)}\n`, "utf8")
  })
}

/** Los turnos desde `since` (ISO), del más viejo al más nuevo. */
export async function readVoiceTurns<T extends { created_at: string }>(
  userId: string,
  since: string
): Promise<T[]> {
  let text = ""
  try {
    text = await fs.readFile(turnsFile(userId), "utf8")
  } catch {
    return []
  }
  return text
    .split("\n")
    .flatMap((line) => {
      try {
        return line ? [JSON.parse(line) as T] : []
      } catch {
        return []
      }
    })
    .filter((turn) => turn.created_at >= since)
}
