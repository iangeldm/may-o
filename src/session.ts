import type { UIMessage } from "ai"
import { randomUUID } from "node:crypto"
import path from "node:path"
import {
  type AgentStore,
  type PermissionRule,
  classifyCommand,
  commandPrefix,
  currentPlatform,
  openStore
} from "@may-o/agent"
import { type PermissionMode, dataDir } from "./config"

/*
 * Las conversaciones de `mayo`, en el SQLite del motor (<home>/data/mayo.db):
 * un proyecto por carpeta y conversaciones dentro. `mayo -c` sigue la última
 * de la carpeta.
 */

export interface CliSession {
  store: AgentStore
  threadId: string
  folder: string
}

export function cliStore(): AgentStore {
  return openStore(dataDir())
}

// Windows y macOS no distinguen mayúsculas en las rutas; Linux sí.
const fold = (value: string) =>
  currentPlatform().paths.caseInsensitive
    ? path.resolve(value).toLowerCase()
    : path.resolve(value)
const sameFolder = (a: string, b: string) => fold(a) === fold(b)

function projectFor(store: AgentStore, folder: string): string {
  const found = store.projects().find((item) => sameFolder(item.folder, folder))
  if (found) return found.id
  const id = randomUUID()
  store.insertProject({
    id,
    name: path.basename(folder) || folder,
    folder: path.resolve(folder),
    createdAt: new Date().toISOString()
  })
  return id
}

/** Las conversaciones de esta carpeta, la más reciente primero. */
export function threadsIn(store: AgentStore, folder: string) {
  const project = store
    .projects()
    .find((item) => sameFolder(item.folder, folder))
  if (!project) return []
  return store
    .threads()
    .filter((thread) => thread.projectId === project.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function openSession(options: {
  folder: string
  mode: PermissionMode
  /** "last": la última de la carpeta; un id: esa; nada: una nueva. */
  resume?: string
}): CliSession {
  const store = cliStore()
  const folder = path.resolve(options.folder)
  if (options.resume) {
    const thread =
      options.resume === "last"
        ? threadsIn(store, folder)[0]
        : store.thread(options.resume)
    if (thread) return { store, threadId: thread.id, folder }
  }
  return { store, threadId: newThread(store, folder, options.mode), folder }
}

export function newThread(
  store: AgentStore,
  folder: string,
  mode: PermissionMode
): string {
  const id = randomUUID()
  const now = new Date().toISOString()
  store.insertThread({
    id,
    projectId: projectFor(store, folder),
    title: "Nueva conversación",
    permissionMode: mode,
    pinned: false,
    // En la terminal se empieza programando; /assistant o /study lo cambian.
    profile: "codigo",
    createdAt: now,
    updatedAt: now
  })
  return id
}

export function readMessages(session: CliSession): UIMessage[] {
  return session.store.messages<UIMessage>(session.threadId)
}

// --- "Sí, siempre" -------------------------------------------------------------

/** Las reglas que guardó la persona (como "Sí, siempre" en Work). */
export function localRules(store: AgentStore): PermissionRule[] {
  try {
    return JSON.parse(store.meta("permissionRules") ?? "[]") as PermissionRule[]
  } catch {
    return []
  }
}

/**
 * Permite siempre ese tipo de comando (`git commit *`), no la herramienta
 * entera; lo peligroso sigue preguntando. Devuelve el prefijo o un error.
 */
export function allowAlways(
  store: AgentStore,
  tool: string,
  input: unknown
): { prefix: string } | { error: string } {
  if (tool !== "sh_run" && tool !== "sh_start") {
    return { error: "Solo los comandos se pueden permitir siempre." }
  }
  const command = String((input as { command?: unknown })?.command ?? "")
  if (!command.trim() || classifyCommand(command) === "dangerous") {
    return { error: "Ese comando siempre pide permiso." }
  }
  const prefix = commandPrefix(command)
  const rule: PermissionRule = {
    permission: tool,
    pattern: `${prefix}*`,
    action: "allow"
  }
  const rules = localRules(store).filter(
    (item) =>
      !(item.permission === rule.permission && item.pattern === rule.pattern)
  )
  store.setMeta("permissionRules", JSON.stringify([...rules, rule].slice(-200)))
  return { prefix }
}
