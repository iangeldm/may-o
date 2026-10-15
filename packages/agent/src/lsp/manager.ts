import { readFile } from "node:fs/promises"
import path from "node:path"
import { type Diagnostic, LspClient } from "./client"
import { LSP_SERVERS, type LspServer, rootFor, serverFor } from "./servers"

/*
 * Los servidores de lenguaje de este proceso: uno por servidor y raíz, se
 * arrancan solos la primera vez que hacen falta, se reusan entre turnos y
 * conversaciones, y se cierran tras un rato sin uso. Uno que no arranca no
 * se vuelve a intentar hasta pasado un tiempo.
 */

const IDLE_MS = 10 * 60_000
const RETRY_MS = 5 * 60_000
/** El primer turno espera más: el servidor carga el proyecto entero. */
const FIRST_WAIT_MS = 15_000
const WAIT_MS = 5_000
const MAX_DIAGNOSTICS = 20

const clients = new Map<string, Promise<LspClient | null>>()
const failed = new Map<string, number>()
/** Los vivos, para matarlos al salir (en `exit` no hay promesas). */
const live = new Set<LspClient>()
let sweeper: NodeJS.Timeout | null = null

export interface LspTarget {
  client: LspClient
  server: LspServer
  root: string
}

/** El servidor para este archivo (arrancándolo si hace falta), o `null`. */
export async function lspFor(
  file: string,
  workspace: string,
  servers: readonly LspServer[] = LSP_SERVERS
): Promise<(LspTarget & { fresh: boolean }) | null> {
  const server = serverFor(file, servers)
  if (!server) return null
  const root = rootFor(file, workspace, server)
  const key = `${server.id}\u0000${root}`
  const since = failed.get(key)
  if (since && Date.now() - since < RETRY_MS) return null
  let fresh = false
  let pending = clients.get(key)
  if (!pending) {
    fresh = true
    pending = start(server, root, key)
    clients.set(key, pending)
  }
  const client = await pending
  if (!client?.alive) {
    clients.delete(key)
    return null
  }
  return { client, server, root, fresh }
}

async function start(server: LspServer, root: string, key: string) {
  const command = server.command(root)
  if (!command) {
    failed.set(key, Date.now())
    return null
  }
  try {
    const client = await LspClient.start(command, root, () => {
      clients.delete(key)
      live.delete(client)
    })
    live.add(client)
    sweep()
    return client
  } catch {
    failed.set(key, Date.now())
    return null
  }
}

/**
 * Los errores de un archivo tras cambiarlo, en líneas cortas para el modelo
 * («12:5 error TS2322: …»). `null` si no hay servidor o no respondió a tiempo.
 */
export async function diagnoseFile(
  file: string,
  workspace: string,
  servers?: readonly LspServer[]
): Promise<string[] | null> {
  const target = await lspFor(file, workspace, servers)
  if (!target) return null
  const text = await readFile(file, "utf8").catch(() => null)
  if (text === null) return null
  const uri = target.client.touch(
    file,
    text,
    target.server.languageId(path.extname(file).toLowerCase())
  )
  const found = await target.client.diagnosticsFor(
    uri,
    target.fresh ? FIRST_WAIT_MS : WAIT_MS
  )
  if (!found) return null
  return formatDiagnostics(found)
}

/** Solo errores (los avisos distraen), ordenados y con tope. */
export function formatDiagnostics(found: Diagnostic[]): string[] {
  const errors = found
    .filter((item) => (item.severity ?? 1) === 1)
    .sort(
      (a, b) =>
        a.range.start.line - b.range.start.line ||
        a.range.start.character - b.range.start.character
    )
  const lines = errors.slice(0, MAX_DIAGNOSTICS).map((item) => {
    const where = `${item.range.start.line + 1}:${item.range.start.character + 1}`
    const code =
      item.code !== undefined ? ` ${item.source ?? ""}${item.code}` : ""
    return `${where} error${code}: ${item.message.split("\n")[0]}`
  })
  if (errors.length > MAX_DIAGNOSTICS) {
    lines.push(`… y ${errors.length - MAX_DIAGNOSTICS} errores más`)
  }
  return lines
}

/** Cierra todos (al salir, o en las pruebas). */
export async function stopAllLsp() {
  const all = await Promise.all(clients.values())
  clients.clear()
  failed.clear()
  await Promise.all(all.map((client) => client?.stop()))
}

/**
 * Cierra los que corren dentro de `folder` (antes de borrarla: en Windows una
 * carpeta que es el directorio de trabajo de un proceso no se puede borrar).
 */
export async function stopLspIn(folder: string) {
  const inside = (root: string) => {
    const relative = path.relative(folder, root)
    return !relative.startsWith("..") && !path.isAbsolute(relative)
  }
  const stopping: Promise<unknown>[] = []
  for (const [key, pending] of clients) {
    const root = key.split("\u0000")[1] ?? ""
    if (!inside(root)) continue
    clients.delete(key)
    failed.delete(key)
    stopping.push(pending.then((client) => client?.stop()))
  }
  await Promise.all(stopping)
}

/** Cada minuto, cierra los que llevan rato sin uso. */
function sweep() {
  if (sweeper) return
  sweeper = setInterval(() => {
    for (const [key, pending] of clients) {
      void pending.then((client) => {
        if (client && Date.now() - client.lastUsed > IDLE_MS) {
          clients.delete(key)
          void client.stop()
        }
      })
    }
    if (clients.size === 0 && sweeper) {
      clearInterval(sweeper)
      sweeper = null
    }
  }, 60_000)
  // No mantiene vivo el proceso (mayo -p termina aunque haya servidores).
  sweeper.unref()
}

process.once("exit", () => {
  for (const client of live) client.kill()
})
