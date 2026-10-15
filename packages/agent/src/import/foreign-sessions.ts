import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"

/*
 * Lo que otros agentes dejaron en este equipo, para traerlo a May-O:
 *
 *   Claude Code   ~/.claude/projects/<carpeta>/<sesión>.jsonl
 *   Codex         ~/.codex/sessions/AAAA/MM/DD/rollout-*.jsonl (y archived_sessions)
 *   OpenCode      ~/.local/share/opencode/opencode.db (SQLite)
 *
 * Solo se leen (nunca se escribe en sus carpetas) y solo el texto de la
 * conversación: lo que dijo la persona y lo que respondió el agente. Las
 * herramientas, el razonamiento y los archivos adjuntos se quedan afuera.
 * También sus instrucciones globales (CLAUDE.md, AGENTS.md).
 */

export type ForeignAgent = "claude-code" | "codex" | "opencode"

export const FOREIGN_AGENT_LABELS: Record<ForeignAgent, string> = {
  "claude-code": "Claude Code",
  codex: "Codex",
  opencode: "OpenCode"
}

export interface ForeignMessage {
  role: "user" | "assistant"
  text: string
  createdAt?: string
}

export interface ForeignSession {
  agent: ForeignAgent
  /** El id de la sesión en el otro agente (para no importarla dos veces). */
  id: string
  title: string
  /** La carpeta donde se trabajó, si se sabe. */
  folder: string | null
  createdAt: string
  updatedAt: string
  messages: ForeignMessage[]
}

export interface ForeignReadOptions {
  /** La carpeta personal (para pruebas). */
  home: string
  /** Solo las sesiones tocadas desde esta fecha. */
  since?: Date
  /** Las más recientes primero; como mucho tantas. */
  limit?: number
}

// Lo que Codex y Claude Code meten como mensaje de la persona sin que ella lo escribiera.
const INJECTED =
  /^\s*(<environment_context>|<user_instructions>|<command-|<local-command-|<system-reminder>|<task-notification>|<bash-(input|stdout|stderr)>|# AGENTS\.md instructions|Caveat: The messages below)/
const MAX_TEXT = 20_000

/** Cuántas sesiones hay de cada agente (para mostrar qué se puede traer). */
export function detectForeignAgents(home: string) {
  return (Object.keys(FOREIGN_AGENT_LABELS) as ForeignAgent[]).map((agent) => ({
    agent,
    label: FOREIGN_AGENT_LABELS[agent],
    sessions: safe(() => sessionFiles(agent, home).length, 0)
  }))
}

/** Las sesiones de un agente, de la más reciente a la más vieja. */
export function readForeignSessions(
  agent: ForeignAgent,
  options: ForeignReadOptions
): ForeignSession[] {
  const since = options.since?.getTime() ?? 0
  const limit = options.limit ?? 200
  if (agent === "opencode") return readOpenCode(options.home, since, limit)
  const files = sessionFiles(agent, options.home)
    .map((file) => ({ file, mtime: safe(() => statSync(file).mtimeMs, 0) }))
    .filter((item) => item.mtime >= since)
    .sort((a, b) => b.mtime - a.mtime)
  const out: ForeignSession[] = []
  for (const { file } of files) {
    if (out.length >= limit) break
    const lines = safe(() => readFileSync(file, "utf8").split("\n"), [])
    const session =
      agent === "claude-code"
        ? parseClaudeCode(lines, path.basename(file, ".jsonl"))
        : parseCodex(lines, path.basename(file, ".jsonl"))
    if (session) out.push(session)
  }
  return out
}

/** Las instrucciones globales de cada agente que existen en este equipo. */
export function foreignInstructions(home: string) {
  const candidates: { agent: ForeignAgent; file: string }[] = [
    { agent: "claude-code", file: path.join(home, ".claude", "CLAUDE.md") },
    { agent: "codex", file: path.join(home, ".codex", "AGENTS.md") },
    {
      agent: "opencode",
      file: path.join(home, ".config", "opencode", "AGENTS.md")
    }
  ]
  return candidates
    .filter((item) => existsSync(item.file))
    .map((item) => ({
      ...item,
      label: FOREIGN_AGENT_LABELS[item.agent],
      text: safe(() => readFileSync(item.file, "utf8"), "").trim()
    }))
    .filter((item) => item.text)
}

// --- Claude Code ---------------------------------------------------------------

/** Una sesión de Claude Code (JSON por línea). */
export function parseClaudeCode(
  lines: string[],
  fallbackId: string
): ForeignSession | null {
  const messages: ForeignMessage[] = []
  let id = fallbackId
  let folder: string | null = null
  let title = ""
  let first = ""
  let last = ""
  for (const line of lines) {
    const entry = parseLine(line)
    if (!entry) continue
    if (typeof entry.sessionId === "string") id = entry.sessionId
    if (typeof entry.cwd === "string") folder ??= entry.cwd
    if (typeof entry.timestamp === "string") {
      first ||= entry.timestamp
      last = entry.timestamp
    }
    if (entry.type === "ai-title" && typeof entry.aiTitle === "string") {
      title = entry.aiTitle
    }
    if (entry.type === "summary" && typeof entry.summary === "string") {
      title ||= entry.summary
    }
    // Los subagentes y lo que el programa agrega no son la conversación.
    if (entry.isSidechain || entry.isMeta) continue
    if (entry.type !== "user" && entry.type !== "assistant") continue
    const message = entry.message as { content?: unknown } | undefined
    const text = textOf(message?.content, ["text"])
    if (!text || INJECTED.test(text)) continue
    messages.push({
      role: entry.type,
      text,
      createdAt:
        typeof entry.timestamp === "string" ? entry.timestamp : undefined
    })
  }
  return finish("claude-code", id, title, folder, first, last, messages)
}

// --- Codex -------------------------------------------------------------------------

/** Un «rollout» de Codex (JSON por línea). */
export function parseCodex(
  lines: string[],
  fallbackId: string
): ForeignSession | null {
  const messages: ForeignMessage[] = []
  let id = fallbackId
  let folder: string | null = null
  let first = ""
  let last = ""
  for (const line of lines) {
    const entry = parseLine(line)
    if (!entry) continue
    const payload = (entry.payload ?? {}) as Record<string, unknown>
    if (typeof entry.timestamp === "string") {
      first ||= entry.timestamp
      last = entry.timestamp
    }
    if (entry.type === "session_meta") {
      if (typeof payload.id === "string") id = payload.id
      if (typeof payload.cwd === "string") folder = payload.cwd
      continue
    }
    if (entry.type !== "response_item" || payload.type !== "message") continue
    const role = payload.role
    if (role !== "user" && role !== "assistant") continue
    const text = textOf(payload.content, ["input_text", "output_text", "text"])
    if (!text || INJECTED.test(text)) continue
    messages.push({
      role,
      text,
      createdAt:
        typeof entry.timestamp === "string" ? entry.timestamp : undefined
    })
  }
  return finish("codex", id, "", folder, first, last, messages)
}

// --- OpenCode ----------------------------------------------------------------------

function readOpenCode(home: string, since: number, limit: number) {
  const file = openCodeDb(home)
  if (!file) return []
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    const sessions = db
      .prepare(
        `select id, title, directory, time_created as created, time_updated as updated
         from session where parent_id is null and time_updated >= ?
         order by time_updated desc limit ?`
      )
      .all(since, limit) as {
      id: string
      title: string
      directory: string
      created: number
      updated: number
    }[]
    const messagesOf = db.prepare(
      "select id, data, time_created as created from message where session_id = ? order by time_created"
    )
    const partsOf = db.prepare(
      "select message_id, data from part where session_id = ? order by time_created"
    )
    return sessions
      .map((session) => {
        const texts = new Map<string, string[]>()
        for (const row of partsOf.all(session.id) as {
          message_id: string
          data: string
        }[]) {
          const part = safe(
            () => JSON.parse(row.data) as Record<string, unknown>,
            {}
          )
          // Solo el texto visible; lo «synthetic» lo agregó OpenCode.
          if (
            part.type !== "text" ||
            part.synthetic ||
            typeof part.text !== "string"
          )
            continue
          texts.set(row.message_id, [
            ...(texts.get(row.message_id) ?? []),
            part.text
          ])
        }
        const messages: ForeignMessage[] = []
        for (const row of messagesOf.all(session.id) as {
          id: string
          data: string
          created: number
        }[]) {
          const data = safe(() => JSON.parse(row.data) as { role?: string }, {})
          const text = (texts.get(row.id) ?? []).join("\n\n").trim()
          if ((data.role !== "user" && data.role !== "assistant") || !text)
            continue
          messages.push({
            role: data.role,
            text: text.slice(0, MAX_TEXT),
            createdAt: new Date(row.created).toISOString()
          })
        }
        return finish(
          "opencode",
          session.id,
          session.title,
          session.directory || null,
          new Date(session.created).toISOString(),
          new Date(session.updated).toISOString(),
          messages
        )
      })
      .filter((session): session is ForeignSession => Boolean(session))
  } finally {
    db.close()
  }
}

function openCodeDb(home: string) {
  const data = process.env.XDG_DATA_HOME ?? path.join(home, ".local", "share")
  const file = path.join(data, "opencode", "opencode.db")
  return existsSync(file) ? file : null
}

// --- Común -------------------------------------------------------------------------

function sessionFiles(agent: ForeignAgent, home: string): string[] {
  if (agent === "opencode") {
    const file = openCodeDb(home)
    if (!file) return []
    const db = new DatabaseSync(file, { readOnly: true })
    try {
      const { count } = db
        .prepare(
          "select count(*) as count from session where parent_id is null"
        )
        .get() as { count: number }
      return Array.from({ length: count }, () => file)
    } finally {
      db.close()
    }
  }
  if (agent === "claude-code") {
    return jsonlFiles(path.join(home, ".claude", "projects"), 1)
  }
  return [
    ...jsonlFiles(path.join(home, ".codex", "sessions"), 3),
    ...jsonlFiles(path.join(home, ".codex", "archived_sessions"), 0)
  ]
}

/** Los .jsonl de una carpeta, hasta `depth` niveles más abajo. */
function jsonlFiles(dir: string, depth: number): string[] {
  const entries = safe(() => readdirSync(dir, { withFileTypes: true }), [])
  return entries.flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return depth > 0 ? jsonlFiles(full, depth - 1) : []
    return entry.name.endsWith(".jsonl") ? [full] : []
  })
}

function parseLine(line: string): Record<string, unknown> | null {
  if (!line.trim()) return null
  try {
    const value = JSON.parse(line) as unknown
    return value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

/** El texto de un `content` (un texto o una lista de partes de esos tipos). */
function textOf(content: unknown, types: string[]): string {
  if (typeof content === "string") return content.trim().slice(0, MAX_TEXT)
  if (!Array.isArray(content)) return ""
  return content
    .filter(
      (part): part is { type: string; text: string } =>
        part &&
        typeof part === "object" &&
        types.includes((part as { type?: string }).type ?? "") &&
        typeof (part as { text?: unknown }).text === "string"
    )
    .map((part) => part.text)
    .join("\n\n")
    .trim()
    .slice(0, MAX_TEXT)
}

function finish(
  agent: ForeignAgent,
  id: string,
  title: string,
  folder: string | null,
  first: string,
  last: string,
  messages: ForeignMessage[]
): ForeignSession | null {
  // Sin nada dicho por la persona no hay conversación que traer.
  const opening = messages.find((message) => message.role === "user")
  if (!opening) return null
  const now = new Date().toISOString()
  return {
    agent,
    id,
    title: (title || opening.text).replace(/\s+/g, " ").trim().slice(0, 80),
    folder,
    createdAt: first || messages[0]?.createdAt || now,
    updatedAt: last || first || now,
    messages
  }
}

function safe<T>(work: () => T, fallback: T): T {
  try {
    return work()
  } catch {
    return fallback
  }
}
