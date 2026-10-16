import { createHash, randomUUID } from "node:crypto"
import { existsSync } from "node:fs"
import path from "node:path"
import { AGENT_CONFIG } from "../config"
import {
  MemoryError,
  applyMemoryOps,
  readEntries
} from "../memory/memory-store"
import { currentPlatform } from "../platform"
import { scanText } from "../prompt/scan"
import type { AgentStore } from "../session/store"
import { FOREIGN_AGENT_LABELS, type ForeignSession } from "./foreign-sessions"

/*
 * Lo importado entra a May-O así:
 *
 *   sesiones   cada una es una conversación de Work (solo texto), en el
 *              proyecto de su carpeta (se crea si la carpeta existe). Su id
 *              sale del de la sesión: importar dos veces no la duplica.
 *              Quedan en la búsqueda (session_search).
 *   memoria    un texto (las memorias de ChatGPT o Claude copiadas, una por
 *              línea) → entradas de USER.md, sin repetir y sin pasarse del
 *              presupuesto. Lo que parece una inyección no entra.
 */

// Una conversación importada no trae más que esto (las muy largas, el final).
const MAX_MESSAGES = AGENT_CONFIG.import.maxMessages

export interface ImportSessionsResult {
  imported: number
  /** Ya estaban (mismo id). */
  skipped: number
  threadIds: string[]
}

/** El id de la conversación de May-O para una sesión de afuera (estable). */
export function importedThreadId(
  session: Pick<ForeignSession, "agent" | "id">
) {
  const hash = createHash("sha256")
    .update(`${session.agent}:${session.id}`)
    .digest("hex")
    .slice(0, 20)
  return `imp-${session.agent}-${hash}`
}

/**
 * Crea una conversación por sesión. `projectFor` decide el proyecto de una
 * carpeta; sin él, el proyecto con esa carpeta, o uno nuevo si la carpeta
 * existe (si no, sin proyecto).
 */
export function importForeignSessions(
  store: AgentStore,
  sessions: ForeignSession[],
  options: { projectFor?: (folder: string | null) => string | null } = {}
): ImportSessionsResult {
  const projectFor = options.projectFor ?? defaultProject(store)
  const result: ImportSessionsResult = {
    imported: 0,
    skipped: 0,
    threadIds: []
  }
  for (const session of sessions) {
    const id = importedThreadId(session)
    if (store.thread(id)) {
      result.skipped += 1
      continue
    }
    store.insertThread({
      id,
      projectId: projectFor(session.folder),
      title: `${session.title} · ${FOREIGN_AGENT_LABELS[session.agent]}`,
      permissionMode: "manual",
      pinned: false,
      profile: null,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt
    })
    const messages = session.messages.slice(-MAX_MESSAGES)
    messages.forEach((message, index) => {
      store.saveMessage(id, {
        id: `${id}-${index}`,
        role: message.role,
        parts: [{ type: "text", text: message.text }],
        metadata: {
          createdAt: message.createdAt ?? session.createdAt,
          importedFrom: session.agent
        }
      })
    })
    // saveMessage la marca como recién tocada: vuelve a su fecha real.
    store.touchThread(id, session.updatedAt)
    result.imported += 1
    result.threadIds.push(id)
  }
  return result
}

function defaultProject(store: AgentStore) {
  const byFolder = new Map(
    store.projects().map((project) => [key(project.folder), project.id])
  )
  return (folder: string | null) => {
    if (!folder) return null
    const found = byFolder.get(key(folder))
    if (found) return found
    if (!existsSync(folder)) return null
    const id = randomUUID()
    store.insertProject({
      id,
      name: path.basename(folder) || folder,
      folder,
      createdAt: new Date().toISOString()
    })
    byFolder.set(key(folder), id)
    return id
  }
}

/** Windows y macOS no distinguen mayúsculas en las rutas; Linux sí. */
function key(folder: string) {
  const clean = path.resolve(folder)
  return currentPlatform().paths.caseInsensitive ? clean.toLowerCase() : clean
}

export interface ImportMemoryResult {
  added: string[]
  /** Repetidas, muy cortas o largas, o que parecían una inyección. */
  skipped: string[]
  /** Se llenó USER.md antes de terminar. */
  full: boolean
}

/** «- Me llamo Ana\n- Uso pnpm» → entradas de USER.md (las que caben). */
export function importMemoryText(
  dataDir: string,
  text: string
): ImportMemoryResult {
  const existing = new Set(
    readEntries(dataDir, "USER").map((entry) => entry.toLowerCase())
  )
  const result: ImportMemoryResult = { added: [], skipped: [], full: false }
  for (const line of text.split(/\r?\n/)) {
    const entry = line
      .replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "")
      .replace(/\s+/g, " ")
      .trim()
    if (!entry) continue
    if (
      entry.length < 4 ||
      entry.length > 400 ||
      existing.has(entry.toLowerCase()) ||
      !scanText(entry, "strict").ok
    ) {
      result.skipped.push(entry)
      continue
    }
    try {
      applyMemoryOps(dataDir, [{ op: "add", file: "USER", text: entry }])
      existing.add(entry.toLowerCase())
      result.added.push(entry)
    } catch (error) {
      if (!(error instanceof MemoryError)) throw error
      result.full = true
      break
    }
  }
  return result
}
