import { existsSync, mkdirSync } from "node:fs"
import path from "node:path"
import { DatabaseSync, type SQLInputValue } from "node:sqlite"
import type { Worktree } from "../snapshot/worktree"
import { migrateJson } from "./migrate"

/*
 * Lo que el agente guarda en este equipo: un SQLite por persona
 * (<userData>/work/<usuario>/mayo.db). Proyectos, conversaciones, mensajes
 * (con búsqueda de texto FTS5), lo que hizo el agente (línea de tiempo), la
 * lista de tareas, los mensajes para encaminar y los trabajos programados.
 *
 * El motor no sabe cómo es un mensaje de la UI: guarda `{ id, role, parts }`
 * como JSON y saca el texto para buscar.
 */

export interface StoredMessage {
  id: string
  role: string
  parts: unknown[]
  metadata?: unknown
}

export interface ProjectRow {
  id: string
  name: string
  folder: string
  createdAt: string
}

export interface ThreadRow {
  id: string
  projectId: string | null
  title: string
  /** Manual, Auto o Plan (solo investiga y propone). */
  permissionMode: "manual" | "auto" | "plan"
  pinned: boolean
  /** Perfil activo del agente (codigo, asistente, estudio, plan). */
  profile: string | null
  /** Trabaja en un git worktree propio en vez de la carpeta del proyecto. */
  worktree: Worktree | null
  createdAt: string
  updatedAt: string
}

/** Para crear una conversación (sin worktree si no se dice). */
export type NewThread = Omit<ThreadRow, "worktree"> &
  Partial<Pick<ThreadRow, "worktree">>

/** Algo que hizo el agente (archivo cambiado, comando corrido…). */
export interface AgentEventRow {
  id: number
  threadId: string
  turnId: string
  kind: string
  detail: string
  undoable: boolean
  createdAt: string
}

export interface SearchHit {
  threadId: string
  messageId: string
  snippet: string
  title: string
  createdAt: string
}

export interface CompactionRow {
  /** Los mensajes hasta este (incluido) quedan resumidos. */
  uptoMessageId: string
  summary: string
  createdAt: string
}

const SCHEMA = `
create table if not exists meta(key text primary key, value text);
create table if not exists projects(
  id text primary key, name text not null, folder text not null, created_at text not null);
create table if not exists threads(
  id text primary key, project_id text, title text not null,
  permission_mode text not null default 'manual', pinned integer not null default 0,
  profile text, system_snapshot text,
  created_at text not null, updated_at text not null);
create table if not exists messages(
  thread_id text not null, id text not null, seq integer not null, role text not null,
  json text not null, created_at text not null, primary key(thread_id, id));
create index if not exists messages_by_seq on messages(thread_id, seq);
create virtual table if not exists messages_fts using fts5(
  text, thread_id unindexed, message_id unindexed, tokenize = 'unicode61 remove_diacritics 2');
create table if not exists compactions(
  thread_id text not null, upto_message_id text not null, summary text not null, created_at text not null);
create table if not exists events(
  id integer primary key, thread_id text not null, turn_id text not null, kind text not null,
  detail text not null, undoable integer not null, created_at text not null);
create index if not exists events_by_thread on events(thread_id, id);
create table if not exists todos(thread_id text primary key, json text not null);
create table if not exists steer(
  id integer primary key, thread_id text not null, text text not null, created_at text not null);
create table if not exists jobs(id text primary key, json text not null);
create table if not exists job_runs(
  id integer primary key, job_id text not null, started_at text not null,
  finished_at text, status text not null, output text);
`

const stores = new Map<string, AgentStore>()

/** El store de una carpeta de datos (uno por proceso y carpeta). */
export function openStore(dataDir: string): AgentStore {
  let store = stores.get(dataDir)
  if (!store) {
    store = new AgentStore(dataDir)
    stores.set(dataDir, store)
  }
  return store
}

/** Cierra los stores abiertos (pruebas). */
export function closeStores() {
  for (const store of stores.values()) store.close()
  stores.clear()
}

export class AgentStore {
  private depth = 0
  readonly db: DatabaseSync

  constructor(readonly dataDir: string) {
    mkdirSync(dataDir, { recursive: true })
    const file = path.join(dataDir, "mayo.db")
    const fresh = !existsSync(file)
    this.db = new DatabaseSync(file)
    this.db.exec("pragma journal_mode = wal; pragma busy_timeout = 3000;")
    this.db.exec(SCHEMA)
    this.addColumn("threads", "worktree", "text")
    if (fresh) migrateJson(this)
  }

  close() {
    this.db.close()
  }

  /** Columnas nuevas en bases de antes (`create table if not exists` no las agrega). */
  private addColumn(table: string, column: string, type: string) {
    const columns = this.all<{ name: string }>(`pragma table_info(${table})`)
    if (!columns.some((item) => item.name === column)) {
      this.db.exec(`alter table ${table} add column ${column} ${type}`)
    }
  }

  /** Varias escrituras como una sola (o ninguna). Dentro de otra, es parte de ella. */
  transaction<T>(work: () => T): T {
    if (this.depth > 0) return work()
    this.db.exec("begin")
    this.depth += 1
    try {
      const result = work()
      this.db.exec("commit")
      return result
    } catch (error) {
      this.db.exec("rollback")
      throw error
    } finally {
      this.depth -= 1
    }
  }

  private all<T>(sql: string, ...params: SQLInputValue[]): T[] {
    return this.db.prepare(sql).all(...params) as T[]
  }

  private get<T>(sql: string, ...params: SQLInputValue[]): T | undefined {
    return this.db.prepare(sql).get(...params) as T | undefined
  }

  private run(sql: string, ...params: SQLInputValue[]) {
    return this.db.prepare(sql).run(...params)
  }

  // --- Proyectos -------------------------------------------------------------

  projects(): ProjectRow[] {
    return this.all<ProjectRecord>(
      "select * from projects order by created_at desc"
    ).map(toProject)
  }

  project(id: string): ProjectRow | null {
    const row = this.get<ProjectRecord>(
      "select * from projects where id = ?",
      id
    )
    return row ? toProject(row) : null
  }

  insertProject(project: ProjectRow) {
    this.run(
      "insert into projects(id, name, folder, created_at) values (?, ?, ?, ?)",
      project.id,
      project.name,
      project.folder,
      project.createdAt
    )
  }

  updateProject(
    id: string,
    patch: Partial<Pick<ProjectRow, "name" | "folder">>
  ) {
    const current = this.project(id)
    if (!current) return false
    this.run(
      "update projects set name = ?, folder = ? where id = ?",
      patch.name ?? current.name,
      patch.folder ?? current.folder,
      id
    )
    return true
  }

  /** Borra el proyecto y devuelve los ids de sus conversaciones borradas. */
  deleteProject(id: string): string[] {
    return this.transaction(() => {
      const threads = this.all<{ id: string }>(
        "select id from threads where project_id = ?",
        id
      ).map((row) => row.id)
      for (const threadId of threads) this.deleteThreadRows(threadId)
      this.run("delete from projects where id = ?", id)
      return threads
    })
  }

  // --- Conversaciones --------------------------------------------------------

  threads(): ThreadRow[] {
    return this.all<ThreadRecord>(
      "select * from threads order by updated_at desc"
    ).map(toThread)
  }

  thread(id: string): ThreadRow | null {
    const row = this.get<ThreadRecord>("select * from threads where id = ?", id)
    return row ? toThread(row) : null
  }

  countThreads(): number {
    return this.get<{ n: number }>("select count(*) as n from threads")?.n ?? 0
  }

  insertThread(thread: NewThread) {
    this.run(
      `insert into threads(id, project_id, title, permission_mode, pinned, profile, worktree, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      thread.id,
      thread.projectId,
      thread.title,
      thread.permissionMode,
      thread.pinned ? 1 : 0,
      thread.profile,
      thread.worktree ? JSON.stringify(thread.worktree) : null,
      thread.createdAt,
      thread.updatedAt
    )
  }

  updateThread(
    id: string,
    patch: Partial<
      Pick<
        ThreadRow,
        "title" | "permissionMode" | "pinned" | "profile" | "worktree"
      >
    >
  ): boolean {
    const current = this.thread(id)
    if (!current) return false
    const next = { ...current, ...patch }
    this.run(
      "update threads set title = ?, permission_mode = ?, pinned = ?, profile = ?, worktree = ? where id = ?",
      next.title,
      next.permissionMode,
      next.pinned ? 1 : 0,
      next.profile,
      next.worktree ? JSON.stringify(next.worktree) : null,
      id
    )
    return true
  }

  /** La marca como tocada ahora (o en `at`: lo importado guarda su fecha real). */
  touchThread(id: string, at = new Date().toISOString()) {
    this.run("update threads set updated_at = ? where id = ?", at, id)
  }

  deleteThread(id: string) {
    this.transaction(() => this.deleteThreadRows(id))
  }

  private deleteThreadRows(id: string) {
    for (const table of [
      "messages",
      "compactions",
      "events",
      "todos",
      "steer"
    ]) {
      this.run(`delete from ${table} where thread_id = ?`, id)
    }
    this.run("delete from messages_fts where thread_id = ?", id)
    this.run("delete from threads where id = ?", id)
  }

  /** El system prompt armado al empezar (foto congelada, por el caché). */
  systemSnapshot(id: string): string | null {
    return (
      this.get<{ system_snapshot: string | null }>(
        "select system_snapshot from threads where id = ?",
        id
      )?.system_snapshot ?? null
    )
  }

  saveSystemSnapshot(id: string, system: string | null) {
    this.run("update threads set system_snapshot = ? where id = ?", system, id)
  }

  // --- Mensajes --------------------------------------------------------------

  messages<T extends StoredMessage = StoredMessage>(threadId: string): T[] {
    return this.all<{ json: string }>(
      "select json from messages where thread_id = ? order by seq",
      threadId
    ).map((row) => JSON.parse(row.json) as T)
  }

  /** Guarda un mensaje o lo reemplaza (mismo id, misma posición). */
  saveMessage(threadId: string, message: StoredMessage) {
    this.transaction(() => {
      const existing = this.get<{ seq: number }>(
        "select seq from messages where thread_id = ? and id = ?",
        threadId,
        message.id
      )
      const seq =
        existing?.seq ??
        (this.get<{ seq: number | null }>(
          "select max(seq) as seq from messages where thread_id = ?",
          threadId
        )?.seq ?? 0) + 1
      const createdAt =
        (message.metadata as { createdAt?: string } | undefined)?.createdAt ??
        new Date().toISOString()
      this.run(
        `insert into messages(thread_id, id, seq, role, json, created_at) values (?, ?, ?, ?, ?, ?)
         on conflict(thread_id, id) do update set json = excluded.json, role = excluded.role`,
        threadId,
        message.id,
        seq,
        message.role,
        JSON.stringify(message),
        createdAt
      )
      this.run(
        "delete from messages_fts where thread_id = ? and message_id = ?",
        threadId,
        message.id
      )
      const text = messageText(message)
      if (text) {
        this.run(
          "insert into messages_fts(text, thread_id, message_id) values (?, ?, ?)",
          text,
          threadId,
          message.id
        )
      }
      this.touchThread(threadId)
    })
  }

  /**
   * Bifurca: una conversación nueva (`thread`) con los mensajes de `sourceId`
   * hasta `uptoMessageId` incluido, y los resúmenes que caben en ellos.
   * Devuelve cuántos mensajes copió (0: ese mensaje no está).
   */
  forkThread(
    sourceId: string,
    uptoMessageId: string,
    thread: NewThread
  ): number {
    return this.transaction(() => {
      const upto = this.get<{ seq: number }>(
        "select seq from messages where thread_id = ? and id = ?",
        sourceId,
        uptoMessageId
      )
      if (!upto) return 0
      this.insertThread(thread)
      const rows = this.all<{ json: string }>(
        "select json from messages where thread_id = ? and seq <= ? order by seq",
        sourceId,
        upto.seq
      )
      const copied = new Set<string>()
      for (const row of rows) {
        const message = JSON.parse(row.json) as StoredMessage
        this.saveMessage(thread.id, message)
        copied.add(message.id)
      }
      for (const compaction of this.compactions(sourceId)) {
        if (copied.has(compaction.uptoMessageId)) {
          this.saveCompaction(
            thread.id,
            compaction.uptoMessageId,
            compaction.summary
          )
        }
      }
      return rows.length
    })
  }

  /** Quita la última respuesta (al regenerar) y la devuelve. */
  removeLastAnswer<T extends StoredMessage>(threadId: string): T | null {
    const last = this.get<{ id: string; role: string; json: string }>(
      "select id, role, json from messages where thread_id = ? order by seq desc limit 1",
      threadId
    )
    if (!last || last.role !== "assistant") return null
    this.removeFrom(threadId, last.id)
    return JSON.parse(last.json) as T
  }

  /** Quita ese mensaje y todo lo que vino después (al editar o revertir). */
  removeFrom(threadId: string, messageId: string): StoredMessage[] {
    return this.transaction(() => {
      const from = this.get<{ seq: number }>(
        "select seq from messages where thread_id = ? and id = ?",
        threadId,
        messageId
      )
      if (!from) return []
      const removed = this.all<{ id: string; json: string }>(
        "select id, json from messages where thread_id = ? and seq >= ? order by seq",
        threadId,
        from.seq
      )
      this.run(
        "delete from messages where thread_id = ? and seq >= ?",
        threadId,
        from.seq
      )
      for (const row of removed) {
        this.run(
          "delete from messages_fts where thread_id = ? and message_id = ?",
          threadId,
          row.id
        )
      }
      // Un resumen que cubría lo quitado ya no sirve.
      const ids = new Set(removed.map((row) => row.id))
      for (const compaction of this.compactions(threadId)) {
        if (ids.has(compaction.uptoMessageId)) {
          this.run(
            "delete from compactions where thread_id = ? and upto_message_id = ?",
            threadId,
            compaction.uptoMessageId
          )
        }
      }
      return removed.map((row) => JSON.parse(row.json) as StoredMessage)
    })
  }

  // --- Compactación ----------------------------------------------------------

  compactions(threadId: string): CompactionRow[] {
    return this.all<{
      upto_message_id: string
      summary: string
      created_at: string
    }>(
      "select * from compactions where thread_id = ? order by rowid",
      threadId
    ).map((row) => ({
      uptoMessageId: row.upto_message_id,
      summary: row.summary,
      createdAt: row.created_at
    }))
  }

  saveCompaction(threadId: string, uptoMessageId: string, summary: string) {
    this.run(
      "insert into compactions(thread_id, upto_message_id, summary, created_at) values (?, ?, ?, ?)",
      threadId,
      uptoMessageId,
      summary,
      new Date().toISOString()
    )
  }

  // --- Buscar en conversaciones pasadas ---------------------------------------

  search(query: string, limit = 10): SearchHit[] {
    const match = ftsQuery(query)
    if (!match) return []
    return this.all<{
      thread_id: string
      message_id: string
      snippet: string
      title: string | null
      created_at: string | null
    }>(
      `select f.thread_id, f.message_id,
              snippet(messages_fts, 0, '«', '»', '…', 16) as snippet,
              t.title, m.created_at
       from messages_fts f
       left join threads t on t.id = f.thread_id
       left join messages m on m.thread_id = f.thread_id and m.id = f.message_id
       where messages_fts match ? order by rank limit ?`,
      match,
      limit
    ).map((row) => ({
      threadId: row.thread_id,
      messageId: row.message_id,
      snippet: row.snippet,
      title: row.title ?? row.thread_id,
      createdAt: row.created_at ?? ""
    }))
  }

  /** Los mensajes desde una fecha (ISO), de todas las conversaciones (para /insights). */
  messagesSince(since: string): {
    threadId: string
    createdAt: string
    message: StoredMessage
  }[] {
    return this.all<{ thread_id: string; created_at: string; json: string }>(
      "select thread_id, created_at, json from messages where created_at >= ? order by created_at",
      since
    ).map((row) => ({
      threadId: row.thread_id,
      createdAt: row.created_at,
      message: JSON.parse(row.json) as StoredMessage
    }))
  }

  /** Los mensajes alrededor de uno (modo "desplazarse"). */
  around(threadId: string, messageId: string, radius = 3): StoredMessage[] {
    const at = this.get<{ seq: number }>(
      "select seq from messages where thread_id = ? and id = ?",
      threadId,
      messageId
    )
    if (!at) return []
    return this.all<{ json: string }>(
      "select json from messages where thread_id = ? and seq between ? and ? order by seq",
      threadId,
      at.seq - radius,
      at.seq + radius
    ).map((row) => JSON.parse(row.json) as StoredMessage)
  }

  // --- Lo que hizo el agente (línea de tiempo) ---------------------------------

  addEvent(event: Omit<AgentEventRow, "id" | "createdAt">) {
    this.run(
      "insert into events(thread_id, turn_id, kind, detail, undoable, created_at) values (?, ?, ?, ?, ?, ?)",
      event.threadId,
      event.turnId,
      event.kind,
      event.detail,
      event.undoable ? 1 : 0,
      new Date().toISOString()
    )
  }

  events(options: { threadId?: string; since?: string; limit?: number } = {}) {
    const where: string[] = []
    const params: SQLInputValue[] = []
    if (options.threadId) {
      where.push("thread_id = ?")
      params.push(options.threadId)
    }
    if (options.since) {
      where.push("created_at >= ?")
      params.push(options.since)
    }
    const sql = `select * from events ${where.length ? `where ${where.join(" and ")}` : ""} order by id desc limit ?`
    return this.all<{
      id: number
      thread_id: string
      turn_id: string
      kind: string
      detail: string
      undoable: number
      created_at: string
    }>(sql, ...params, options.limit ?? 200).map((row): AgentEventRow => ({
      id: row.id,
      threadId: row.thread_id,
      turnId: row.turn_id,
      kind: row.kind,
      detail: row.detail,
      undoable: row.undoable === 1,
      createdAt: row.created_at
    }))
  }

  // --- Tareas (todo) ----------------------------------------------------------

  todos<T>(threadId: string): T[] {
    const row = this.get<{ json: string }>(
      "select json from todos where thread_id = ?",
      threadId
    )
    return row ? (JSON.parse(row.json) as T[]) : []
  }

  saveTodos(threadId: string, items: unknown[]) {
    this.run(
      "insert into todos(thread_id, json) values (?, ?) on conflict(thread_id) do update set json = excluded.json",
      threadId,
      JSON.stringify(items)
    )
  }

  // --- Encaminar (mensajes mientras trabaja) -----------------------------------

  pushSteer(threadId: string, text: string) {
    this.run(
      "insert into steer(thread_id, text, created_at) values (?, ?, ?)",
      threadId,
      text,
      new Date().toISOString()
    )
  }

  /** Saca los mensajes pendientes (se entregan una sola vez). */
  takeSteer(threadId: string): string[] {
    return this.transaction(() => {
      const rows = this.all<{ text: string }>(
        "select text from steer where thread_id = ? order by id",
        threadId
      )
      this.run("delete from steer where thread_id = ?", threadId)
      return rows.map((row) => row.text)
    })
  }

  // --- Trabajos programados ------------------------------------------------------

  jobs<T>(): T[] {
    return this.all<{ json: string }>("select json from jobs").map(
      (row) => JSON.parse(row.json) as T
    )
  }

  saveJob(job: { id: string }) {
    this.run(
      "insert into jobs(id, json) values (?, ?) on conflict(id) do update set json = excluded.json",
      job.id,
      JSON.stringify(job)
    )
  }

  deleteJob(id: string) {
    this.run("delete from jobs where id = ?", id)
  }

  startJobRun(jobId: string): number {
    const result = this.run(
      "insert into job_runs(job_id, started_at, status) values (?, ?, 'running')",
      jobId,
      new Date().toISOString()
    )
    return Number(result.lastInsertRowid)
  }

  finishJobRun(id: number, status: string, output: string) {
    this.run(
      "update job_runs set finished_at = ?, status = ?, output = ? where id = ?",
      new Date().toISOString(),
      status,
      output.slice(0, 20_000),
      id
    )
  }

  jobRuns(jobId: string, limit = 20) {
    return this.all<{
      id: number
      started_at: string
      finished_at: string | null
      status: string
      output: string | null
    }>(
      "select * from job_runs where job_id = ? order by id desc limit ?",
      jobId,
      limit
    )
  }

  // --- Metadatos ---------------------------------------------------------------

  meta(key: string): string | null {
    return (
      this.get<{ value: string }>("select value from meta where key = ?", key)
        ?.value ?? null
    )
  }

  setMeta(key: string, value: string) {
    this.run(
      "insert into meta(key, value) values (?, ?) on conflict(key) do update set value = excluded.value",
      key,
      value
    )
  }
}

interface ProjectRecord {
  id: string
  name: string
  folder: string
  created_at: string
}

interface ThreadRecord {
  id: string
  project_id: string | null
  title: string
  permission_mode: string
  pinned: number
  profile: string | null
  worktree: string | null
  created_at: string
  updated_at: string
}

function toProject(row: ProjectRecord): ProjectRow {
  return {
    id: row.id,
    name: row.name,
    folder: row.folder,
    createdAt: row.created_at
  }
}

function toThread(row: ThreadRecord): ThreadRow {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    permissionMode:
      row.permission_mode === "auto" || row.permission_mode === "plan"
        ? row.permission_mode
        : "manual",
    pinned: row.pinned === 1,
    profile: row.profile,
    worktree: parseWorktree(row.worktree),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function parseWorktree(json: string | null): Worktree | null {
  if (!json) return null
  try {
    const value = JSON.parse(json) as Partial<Worktree>
    return value.folder && value.branch && value.base && value.repo
      ? (value as Worktree)
      : null
  } catch {
    return null
  }
}

/** El texto de un mensaje para buscarlo (sin herramientas ni archivos). */
export function messageText(message: StoredMessage): string {
  return message.parts
    .map((part) => {
      const item = part as { type?: string; text?: string }
      return item.type === "text" && typeof item.text === "string"
        ? item.text
        : ""
    })
    .filter(Boolean)
    .join("\n")
    .slice(0, 50_000)
}

/** Palabras sueltas → consulta FTS5 segura (cada una entre comillas, con prefijo). */
function ftsQuery(query: string): string {
  return query
    .split(/\s+/)
    .map((word) => word.replace(/["*^():]/g, "").trim())
    .filter((word) => word.length > 1)
    .slice(0, 12)
    .map((word) => `"${word}"*`)
    .join(" ")
}
