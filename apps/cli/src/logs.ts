import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  watch
} from "node:fs"
import path from "node:path"
import { redact } from "@may-o/agent"
import { mayoHome } from "./config"

/*
 * Los registros de `mayo serve` y `mayo gateway` en <home>/logs/<parte>.log:
 * una línea por evento («2026-10-15T21:40:00Z warn  …»), sin secretos
 * (pasan por redact) y con rotación (5 MB → .1). `mayo logs` y /server los
 * leen; `-f` sigue lo nuevo.
 */

export type LogLevel = "info" | "warn" | "error"
export const LOG_PARTS = ["serve", "gateway"] as const
export type LogPart = (typeof LOG_PARTS)[number]

const MAX_BYTES = 5 * 1024 * 1024
const ORDER: Record<LogLevel, number> = { info: 0, warn: 1, error: 2 }

export const logsDir = () => path.join(mayoHome(), "logs")
const fileOf = (part: LogPart) => path.join(logsDir(), `${part}.log`)

export function log(part: LogPart, level: LogLevel, message: string) {
  try {
    mkdirSync(logsDir(), { recursive: true })
    const file = fileOf(part)
    if (existsSync(file) && statSync(file).size > MAX_BYTES) {
      renameSync(file, `${file}.1`)
    }
    const line = redact(message.replace(/\s*\n\s*/g, " ⏎ ")).slice(0, 4000)
    appendFileSync(
      file,
      `${new Date().toISOString()} ${level.padEnd(5)} ${line}\n`
    )
  } catch {
    // Sin registro no se cae el servidor.
  }
}

export interface LogLine {
  at: string
  level: LogLevel
  text: string
  raw: string
}

function parse(raw: string): LogLine | null {
  const match = /^(\S+) (info|warn|error)\s+(.*)$/.exec(raw)
  if (!match) return null
  return {
    at: match[1] ?? "",
    level: match[2] as LogLevel,
    text: match[3] ?? "",
    raw
  }
}

/** «30m», «2h», «1d» → milisegundos (`null` si no se entiende). */
export function parseSince(value: string | undefined): number | null {
  const match = /^(\d+)\s*(m|h|d)$/i.exec(value?.trim() ?? "")
  if (!match) return null
  const unit = { m: 60_000, h: 3_600_000, d: 86_400_000 }[
    (match[2] ?? "m").toLowerCase() as "m" | "h" | "d"
  ]
  return Number(match[1]) * unit
}

export function readLogs(
  part: LogPart,
  options: { lines?: number; level?: LogLevel; sinceMs?: number | null } = {}
): LogLine[] {
  const file = fileOf(part)
  if (!existsSync(file)) return []
  const minimum = ORDER[options.level ?? "info"]
  const since = options.sinceMs ? Date.now() - options.sinceMs : 0
  const all = readFileSync(file, "utf8")
    .split("\n")
    .flatMap((raw) => {
      const line = parse(raw)
      return line ? [line] : []
    })
    .filter(
      (line) =>
        ORDER[line.level] >= minimum && (!since || Date.parse(line.at) >= since)
    )
  return all.slice(-(options.lines ?? 200))
}

/** Sigue el archivo y avisa cada línea nueva. Devuelve cómo dejar de seguir. */
export function followLogs(
  part: LogPart,
  onLine: (line: LogLine) => void,
  level: LogLevel = "info"
): () => void {
  mkdirSync(logsDir(), { recursive: true })
  let seen = readLogs(part, { lines: 100_000, level }).length
  const watcher = watch(logsDir(), (_event, name) => {
    if (name !== `${part}.log`) return
    const all = readLogs(part, { lines: 100_000, level })
    // Rotó: empieza de nuevo.
    if (all.length < seen) seen = 0
    for (const line of all.slice(seen)) onLine(line)
    seen = all.length
  })
  return () => watcher.close()
}
