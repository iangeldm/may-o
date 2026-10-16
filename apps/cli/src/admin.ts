import { readConfig } from "./config"
import { type Check, runDoctor } from "./doctor"
import { CHANNEL_IDS, CHANNEL_LABELS } from "./gateway/channel"
import { isConfigured, isStarted, missingFor } from "./gateway/settings"
import { type LogLevel, type LogLine, type LogPart, readLogs } from "./logs"
import { addUser, listUsers, removeUser, rotateToken } from "./server/users"

/*
 * Administrar un `mayo serve`: el de este equipo (se leen sus archivos
 * directo) o uno remoto (por /v1/admin/*, con el token de la dueña). La TUI
 * (/server) y la API usan esto; nunca muestra un token salvo al crearlo.
 */

export interface ServerSnapshot {
  people: { name: string; role: string; createdAt: string }[]
  channels: {
    id: string
    label: string
    ready: boolean
    started: boolean
    missing: string[]
  }[]
}

export interface ServerStatus extends ServerSnapshot {
  url: string
  /** ¿Responde /v1/health? */
  reachable: boolean
  version?: string
  /** Segundos desde que arrancó (solo remoto: lo dice el servidor). */
  uptime?: number
}

export interface AdminClient {
  kind: "local" | "remote"
  label: string
  status(): Promise<ServerStatus>
  addUser(
    name: string,
    admin: boolean
  ): Promise<{ name: string; role: string; token: string }>
  removeUser(name: string): Promise<void>
  rotateToken(name: string): Promise<string>
  logs(part: LogPart, level?: LogLevel): Promise<LogLine[]>
  doctor(): Promise<Check[]>
}

/** Lo que se ve de este servidor sin preguntarle nada (sus archivos). */
export function snapshot(): ServerSnapshot {
  return {
    people: listUsers().map((user) => ({
      name: user.name,
      role: user.role,
      createdAt: user.createdAt
    })),
    channels: CHANNEL_IDS.map((id) => ({
      id,
      label: CHANNEL_LABELS[id],
      ready: isConfigured(id),
      started: isStarted(id),
      missing: missingFor(id)
    }))
  }
}

export function localUrl() {
  const serve = readConfig().serve ?? {}
  const host =
    !serve.host || serve.host === "0.0.0.0" || serve.host === "::"
      ? "127.0.0.1"
      : serve.host
  return `http://${host}:${serve.port ?? 4747}`
}

async function health(url: string, token?: string) {
  try {
    const response = await fetch(`${url}/v1/health`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: AbortSignal.timeout(2500)
    })
    if (!response.ok) return null
    return (await response.json()) as { version?: string }
  } catch {
    return null
  }
}

export function localAdmin(): AdminClient {
  return {
    kind: "local",
    label: "este equipo",
    async status() {
      const url = localUrl()
      const alive = await health(url)
      return {
        url,
        reachable: Boolean(alive),
        version: alive?.version,
        ...snapshot()
      }
    },
    async addUser(name, admin) {
      const first = listUsers().length === 0
      const { user, token } = addUser(name, admin || first ? "admin" : "user")
      return { name: user.name, role: user.role, token }
    },
    async removeUser(name) {
      removeUser(name)
    },
    async rotateToken(name) {
      return rotateToken(name).token
    },
    async logs(part, level) {
      return readLogs(part, { lines: 300, level })
    },
    doctor: runDoctor
  }
}

export function remoteAdmin(url: string, token: string): AdminClient {
  const base = url.replace(/\/+$/, "")
  const call = async <T>(
    path: string,
    init: { method?: string; body?: unknown } = {}
  ): Promise<T> => {
    const response = await fetch(`${base}/v1/admin${path}`, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body ? { "Content-Type": "application/json" } : {})
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(15_000)
    })
    const data = (await response.json().catch(() => ({}))) as T & {
      error?: string
    }
    if (!response.ok) {
      throw new Error(
        data.error ??
          (response.status === 403
            ? "Ese token no es de la dueña del servidor."
            : `El servidor respondió ${response.status}.`)
      )
    }
    return data
  }
  return {
    kind: "remote",
    label: new URL(base).host,
    async status() {
      const alive = await health(base, token)
      if (!alive) {
        return { url: base, reachable: false, people: [], channels: [] }
      }
      const data = await call<ServerStatus>("/status")
      return { ...data, url: base, reachable: true }
    },
    addUser: (name, admin) =>
      call("/users", { body: { name, admin } }) as Promise<{
        name: string
        role: string
        token: string
      }>,
    async removeUser(name) {
      await call(`/users/${encodeURIComponent(name)}`, { method: "DELETE" })
    },
    async rotateToken(name) {
      const { token: next } = await call<{ token: string }>(
        `/users/${encodeURIComponent(name)}/token`,
        { method: "POST" }
      )
      return next
    },
    async logs(part, level) {
      const { lines } = await call<{ lines: LogLine[] }>(
        `/logs?part=${part}${level ? `&level=${level}` : ""}`
      )
      return lines
    },
    async doctor() {
      const { checks } = await call<{ checks: Check[] }>("/doctor")
      return checks
    }
  }
}
