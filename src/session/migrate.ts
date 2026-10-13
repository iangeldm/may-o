import { existsSync, readFileSync, readdirSync, renameSync } from "node:fs"
import path from "node:path"
import type { AgentStore, StoredMessage } from "./store"

/*
 * Antes de SQLite, Work guardaba JSON: index.json (proyectos y
 * conversaciones) y threads/<id>.json (mensajes). La primera vez que se abre
 * la base se importan en una transacción y los JSON quedan como respaldo
 * (index.json.bak, threads.bak/).
 */

interface LegacyIndex {
  projects?: {
    id: string
    name: string
    folder: string
    createdAt: string
  }[]
  threads?: {
    id: string
    projectId: string | null
    title: string
    permissionMode?: string
    pinned?: boolean
    createdAt: string
    updatedAt: string
  }[]
}

export function migrateJson(store: AgentStore) {
  const indexFile = path.join(store.dataDir, "index.json")
  const threadsDir = path.join(store.dataDir, "threads")
  if (!existsSync(indexFile) && !existsSync(threadsDir)) return

  const index = readJson<LegacyIndex>(indexFile) ?? {}
  store.transaction(() => {
    for (const project of index.projects ?? []) {
      store.insertProject(project)
    }
    for (const thread of index.threads ?? []) {
      store.insertThread({
        id: thread.id,
        projectId: thread.projectId,
        title: thread.title,
        permissionMode: thread.permissionMode === "auto" ? "auto" : "manual",
        pinned: Boolean(thread.pinned),
        profile: null,
        createdAt: thread.createdAt,
        updatedAt: thread.updatedAt
      })
    }
  })

  const known = new Set((index.threads ?? []).map((thread) => thread.id))
  if (existsSync(threadsDir)) {
    for (const name of readdirSync(threadsDir)) {
      if (!name.endsWith(".json")) continue
      const id = name.slice(0, -5)
      // La de la voz puede no estar en el índice (se crea con su primer mensaje).
      if (!known.has(id) && id !== "voz") continue
      if (!known.has(id)) {
        const now = new Date().toISOString()
        store.insertThread({
          id,
          projectId: null,
          title: "Mayo · voz",
          permissionMode: "manual",
          pinned: false,
          profile: null,
          createdAt: now,
          updatedAt: now
        })
      }
      const messages = readJson<StoredMessage[]>(path.join(threadsDir, name))
      for (const message of messages ?? []) store.saveMessage(id, message)
    }
  }
  // saveMessage sube la fecha de cada conversación: se devuelve la original.
  for (const thread of index.threads ?? []) {
    store.db
      .prepare("update threads set updated_at = ? where id = ?")
      .run(thread.updatedAt, thread.id)
  }

  if (existsSync(indexFile)) renameSync(indexFile, `${indexFile}.bak`)
  if (existsSync(threadsDir)) renameSync(threadsDir, `${threadsDir}.bak`)
  store.setMeta("migratedFromJson", new Date().toISOString())
}

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T
  } catch {
    return null
  }
}
