import { type AgentStore, openStore } from "@may-o/agent"
import { existsSync, promises as fs, renameSync } from "node:fs"
import path from "node:path"
import "server-only"
import { SITE } from "@/config/site"
import type { ChatMessage, PermissionMode } from "@/features/chat"
import { userDataDir } from "@/libs/user-data"
import {
  VOICE_THREAD_ID,
  type WorkIndex,
  type WorkProject,
  type WorkThread,
  type WorkWorktree
} from "../types"

/*
 * Donde viven Work y la voz: en este equipo, nunca en la base de datos. El
 * servidor de Next corre en el PC de la persona (escritorio), así que lee y
 * escribe aquí directamente. Esta es la cara de Work sobre el store del motor
 * (@may-o/agent, session/store.ts).
 *
 *   <userData>/work/<usuario>/mayo.db             SQLite: proyectos, conversaciones, mensajes…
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

export { userDataDir }

/**
 * <userData>/AGENTS.md: las instrucciones para todas las conversaciones del
 * agente (como el AGENTS.md de cada proyecto). Si quedó un MAYO.md de antes,
 * se renombra.
 */
export function globalInstructionsFile(): string {
  const file = path.join(userDataDir(), "AGENTS.md")
  const legacy = path.join(userDataDir(), "MAYO.md")
  if (!existsSync(file) && existsSync(legacy)) renameSync(legacy, file)
  return file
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
  const settings = await readDesktopSettings()
  return settings.workPermission === "auto" ? "auto" : "manual"
}

/** Los ajustes de este equipo que usa el agente (los escribe Electron). */
export function readDesktopSettings(): Promise<{
  workPermission?: unknown
  auxModel?: string
  subagentModel?: string
  fallbackModel?: string
  visionModel?: string
  imageModel?: string
  maxSteps?: number
  smartReview?: boolean
  /** `false`: no formatear tras editar. */
  format?: boolean
  /** `false`: sin servidores de lenguaje en Work. */
  lsp?: boolean
  /** `false`: sin las herramientas de GitHub (usan el `gh` del equipo). */
  github?: boolean
  jobs?: boolean
  assistantWorkspace?: string
}> {
  return readJson(path.join(userDataDir(), "desktop.json"), {})
}

// --- Escritura ordenada ---------------------------------------------------------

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

/** El store SQLite de esta persona (lo abre y migra los JSON la primera vez). */
export function workStore(userId: string): AgentStore {
  return openStore(userDir(userId))
}

// --- Proyectos y conversaciones ---------------------------------------------------

export async function readIndex(userId: string): Promise<WorkIndex> {
  const store = workStore(userId)
  // Las más recientes primero (como el sidebar del chat).
  return { projects: store.projects(), threads: store.threads().map(toThread) }
}

export async function getProject(
  userId: string,
  id: string
): Promise<WorkProject | null> {
  return workStore(userId).project(id)
}

export async function createProject(
  userId: string,
  input: { name: string; folder: string }
): Promise<WorkProject | null> {
  const store = workStore(userId)
  if (store.projects().length >= LIMITS.maxProjects) return null
  const project: WorkProject = {
    id: crypto.randomUUID(),
    name: input.name.trim().slice(0, LIMITS.projectNameLength),
    folder: input.folder,
    createdAt: new Date().toISOString()
  }
  store.insertProject(project)
  return project
}

export async function updateProject(
  userId: string,
  id: string,
  patch: Partial<Pick<WorkProject, "name" | "folder">>
): Promise<boolean> {
  return workStore(userId).updateProject(id, patch)
}

/**
 * Borra el proyecto y sus conversaciones (la carpeta del equipo no se toca).
 * Devuelve los worktrees que tenían, para soltarlos.
 */
export async function deleteProject(
  userId: string,
  id: string
): Promise<WorkWorktree[]> {
  const store = workStore(userId)
  const worktrees = store
    .threads()
    .flatMap((thread) =>
      thread.projectId === id && thread.worktree ? [thread.worktree] : []
    )
  const removed = store.deleteProject(id)
  await Promise.all(
    removed.map((threadId) => removeThreadFiles(userId, threadId))
  )
  return worktrees
}

export async function getThread(
  userId: string,
  id: string
): Promise<WorkThread | null> {
  if (!isValidId(id)) return null
  const thread = workStore(userId).thread(id)
  if (!thread && id === VOICE_THREAD_ID) return voiceThread()
  return thread ? toThread(thread) : null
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
    profile: null,
    worktree: null,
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
  return locked(userId, async () => {
    const store = workStore(userId)
    const existing = store.thread(input.id)
    if (existing) return toThread(existing)
    const voice = input.id === VOICE_THREAD_ID
    if (!voice && !(input.projectId && store.project(input.projectId))) {
      return null
    }
    if (store.countThreads() >= LIMITS.maxThreads) return null
    const thread = voice
      ? voiceThread()
      : {
          ...voiceThread(),
          id: input.id,
          projectId: input.projectId,
          title: input.title,
          permissionMode: input.permissionMode
        }
    store.insertThread(thread)
    return thread
  })
}

export async function updateThread(
  userId: string,
  id: string,
  patch: Partial<
    Pick<
      WorkThread,
      "title" | "permissionMode" | "pinned" | "profile" | "worktree"
    >
  >
): Promise<boolean> {
  return workStore(userId).updateThread(id, patch)
}

/** Borra la conversación; devuelve su worktree (si tenía), para soltarlo. */
export async function deleteThread(
  userId: string,
  id: string
): Promise<WorkWorktree | null> {
  const store = workStore(userId)
  const worktree = store.thread(id)?.worktree ?? null
  store.deleteThread(id)
  await removeThreadFiles(userId, id)
  return worktree
}

async function removeThreadFiles(userId: string, id: string) {
  await fs.rm(path.join(userDir(userId), "checkpoints", id), {
    recursive: true,
    force: true
  })
}

function toThread(row: WorkThread): WorkThread {
  return row
}

// --- Mensajes -------------------------------------------------------------------

export async function readMessages(
  userId: string,
  id: string
): Promise<ChatMessage[]> {
  return workStore(userId).messages<ChatMessage>(id)
}

/** Guarda un mensaje (o lo reemplaza si ya existe, p. ej. tras un permiso). */
export async function saveMessage(
  userId: string,
  id: string,
  message: ChatMessage
): Promise<void> {
  workStore(userId).saveMessage(id, message)
}

/** Al regenerar: quita la última respuesta y la devuelve. */
export async function removeLastAnswer(
  userId: string,
  id: string
): Promise<ChatMessage | null> {
  return workStore(userId).removeLastAnswer<ChatMessage>(id)
}

/** Al editar: quita ese mensaje y todo lo que vino después. */
export async function rewindMessages(
  userId: string,
  id: string,
  messageId: string
): Promise<void> {
  workStore(userId).removeFrom(id, messageId)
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
