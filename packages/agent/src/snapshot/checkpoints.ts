import { promises as fs } from "node:fs"
import path from "node:path"
import { AGENT_CONFIG } from "../config"
import type { UndoPreview } from "../protocol"

/*
 * Deshacer, como los checkpoints de Claude Code: antes de que el agente cambie
 * un archivo o carpeta se guarda cómo estaba, y "Deshacer" lo devuelve. Un
 * turno (tu mensaje y todo lo que hizo el agente por él, permisos incluidos)
 * es un punto de restauración. Los comandos no se pueden deshacer: quedan
 * anotados para avisarlo. Sin Next: se prueba con una carpeta temporal.
 */

const LIMITS = AGENT_CONFIG.tools

type Entry =
  /** Cómo estaba `target` (`backup` null: no existía → al deshacer se quita). */
  | { type: "restore"; target: string; backup: string | null }
  /** Se movió: al deshacer vuelve. */
  | { type: "move"; from: string; to: string }
  /** No se guardó copia (muy pesado): no se puede deshacer. */
  | { type: "skip"; target: string; reason: string }
  | { type: "command"; command: string }

interface Manifest {
  turnId: string
  createdAt: string
  undone: boolean
  entries: Entry[]
}

export interface Checkpoint {
  /** Antes de crear, cambiar o borrar `target`: guarda cómo estaba (una vez por turno). */
  before: (target: string) => Promise<void>
  moved: (from: string, to: string) => Promise<void>
  command: (command: string) => Promise<void>
}

/** El punto de restauración de un turno, en `dir/<turnId>`. */
export function createCheckpoint(dir: string, turnId: string): Checkpoint {
  const root = path.join(dir, turnId)
  const file = path.join(root, "manifest.json")
  const seen = new Set<string>()
  let manifest: Promise<Manifest> | null = null

  // Se lee una vez (tras un permiso, el turno sigue en el mismo punto).
  function load() {
    manifest ??= readManifest(file).then(
      (saved) =>
        saved ?? {
          turnId,
          createdAt: new Date().toISOString(),
          undone: false,
          entries: []
        }
    )
    return manifest
  }

  async function add(entry: Entry) {
    const current = await load()
    current.entries.push(entry)
    await fs.mkdir(root, { recursive: true })
    await fs.writeFile(file, JSON.stringify(current), "utf8")
    await prune(dir, turnId)
  }

  return {
    async before(target) {
      const key = target.toLowerCase()
      const current = await load()
      const known = current.entries.some(
        (entry) => "target" in entry && entry.target.toLowerCase() === key
      )
      if (seen.has(key) || known) return
      seen.add(key)
      // mkdir crea toda la ruta: se recuerda la carpeta más alta que no existía.
      const created = await highestMissing(target)
      if (created)
        return add({ type: "restore", target: created, backup: null })

      const size = await measure(target)
      if (
        size.bytes > LIMITS.checkpointMaxBytes ||
        size.files > LIMITS.checkpointMaxFiles
      ) {
        return add({
          type: "skip",
          target,
          reason: "muy pesado para guardar una copia"
        })
      }
      const backup = path.join(root, "files", String(current.entries.length))
      await fs.mkdir(path.dirname(backup), { recursive: true })
      await fs.cp(target, backup, { recursive: true })
      await add({ type: "restore", target, backup })
    },
    moved: (from, to) => add({ type: "move", from, to }),
    command: (command) => add({ type: "command", command })
  }
}

/** Lo que haría "Deshacer" con el último turno que cambió algo (`null`: nada). */
export async function previewUndo(dir: string): Promise<UndoPreview | null> {
  const last = await lastUndoable(dir)
  return last ? describe(last.manifest) : null
}

/**
 * Deshace el último turno que cambió algo, del último cambio al primero. Lo
 * que se quita (archivos que creó el agente) va a `discard`: la Papelera.
 */
export async function undoLast(
  dir: string,
  discard: (target: string) => Promise<void>
): Promise<UndoPreview | null> {
  const last = await lastUndoable(dir)
  if (!last) return null
  return undoManifest(last.manifest, last.file, discard)
}

/**
 * Lo que haría volver a antes de esos turnos (los de un mensaje en adelante):
 * todo lo que cambiaron, del más nuevo al más viejo. `null`: ninguno cambió
 * nada que se pueda deshacer.
 */
export async function previewTurns(
  dir: string,
  turnIds: string[]
): Promise<UndoPreview | null> {
  const turns = await pendingTurns(dir, turnIds)
  if (turns.length === 0) return null
  const all = turns.map(({ manifest }) => describe(manifest))
  return {
    changes: [...new Set(all.flatMap((item) => item.changes))],
    notes: [...new Set(all.flatMap((item) => item.notes))]
  }
}

/** Deshace esos turnos, del más nuevo al más viejo (volver a un mensaje). */
export async function undoTurns(
  dir: string,
  turnIds: string[],
  discard: (target: string) => Promise<void>
): Promise<UndoPreview | null> {
  const turns = await pendingTurns(dir, turnIds)
  if (turns.length === 0) return null
  const results: UndoPreview[] = []
  for (const { manifest, file } of turns) {
    results.push(await undoManifest(manifest, file, discard))
  }
  return {
    changes: results.flatMap((item) => item.changes),
    notes: [...new Set(results.flatMap((item) => item.notes))]
  }
}

async function undoManifest(
  manifest: Manifest,
  file: string,
  discard: (target: string) => Promise<void>
): Promise<UndoPreview> {
  const failed: string[] = []

  for (const entry of [...manifest.entries].reverse()) {
    try {
      if (entry.type === "move") {
        if (await exists(entry.to)) {
          await fs.mkdir(path.dirname(entry.from), { recursive: true })
          await fs.rename(entry.to, entry.from)
        }
      }
      if (entry.type === "restore") {
        if (await exists(entry.target)) await discard(entry.target)
        if (entry.backup) {
          await fs.mkdir(path.dirname(entry.target), { recursive: true })
          await fs.cp(entry.backup, entry.target, { recursive: true })
        }
      }
    } catch {
      failed.push(
        path.basename(
          entry.type === "move"
            ? entry.to
            : "target" in entry
              ? entry.target
              : ""
        )
      )
    }
  }

  manifest.undone = true
  await fs.writeFile(file, JSON.stringify(manifest), "utf8")
  // Las copias ya no hacen falta.
  await fs.rm(path.join(path.dirname(file), "files"), {
    recursive: true,
    force: true
  })
  const summary = describe(manifest)
  if (failed.length > 0) {
    summary.notes.push(`No pude restaurar: ${failed.join(", ")}.`)
  }
  return summary
}

// --- Piezas ---------------------------------------------------------------------

async function lastUndoable(dir: string) {
  const turns = await listTurns(dir)
  for (const turn of turns.reverse()) {
    const file = path.join(dir, turn, "manifest.json")
    const manifest = await readManifest(file)
    const changes = manifest?.entries.some((entry) => entry.type !== "command")
    if (manifest && !manifest.undone && changes) return { manifest, file }
  }
  return null
}

/** Esos turnos sin deshacer que cambiaron algo, del más nuevo al más viejo. */
async function pendingTurns(dir: string, turnIds: string[]) {
  const wanted = new Set(turnIds)
  const turns = (await listTurns(dir)).filter((name) => wanted.has(name))
  const found: { manifest: Manifest; file: string }[] = []
  for (const turn of turns.reverse()) {
    const file = path.join(dir, turn, "manifest.json")
    const manifest = await readManifest(file)
    if (manifest && !manifest.undone && manifest.entries.length > 0) {
      found.push({ manifest, file })
    }
  }
  return found
}

/** Los turnos guardados, del más viejo al más nuevo. */
async function listTurns(dir: string) {
  const names = await fs.readdir(dir).catch(() => [] as string[])
  const dated = await Promise.all(
    names.map(async (name) => {
      const manifest = await readManifest(path.join(dir, name, "manifest.json"))
      return { name, createdAt: manifest?.createdAt ?? "" }
    })
  )
  return dated
    .filter((item) => item.createdAt)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((item) => item.name)
}

/** Solo los últimos `checkpointTurns` turnos guardan copias. */
async function prune(dir: string, keep: string) {
  const turns = await listTurns(dir)
  const old = turns.slice(0, Math.max(0, turns.length - LIMITS.checkpointTurns))
  for (const name of old) {
    if (name !== keep) {
      await fs.rm(path.join(dir, name), { recursive: true, force: true })
    }
  }
}

function describe(manifest: Manifest): UndoPreview {
  const changes: string[] = []
  const notes: string[] = []
  const name = (target: string) => path.basename(target) || target
  for (const entry of manifest.entries) {
    if (entry.type === "restore") {
      changes.push(
        entry.backup
          ? `Restaura ${name(entry.target)}`
          : `Quita ${name(entry.target)}`
      )
    }
    if (entry.type === "move") {
      changes.push(
        `Devuelve ${name(entry.to)} a ${name(path.dirname(entry.from))}`
      )
    }
    if (entry.type === "skip") {
      notes.push(
        `${name(entry.target)} no se puede deshacer (${entry.reason}).`
      )
    }
    if (entry.type === "command") {
      notes.push(`El comando «${entry.command.slice(0, 60)}» no se deshace.`)
    }
  }
  return { changes, notes }
}

async function readManifest(file: string): Promise<Manifest | null> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as Manifest
  } catch {
    return null
  }
}

async function exists(target: string) {
  return fs
    .stat(target)
    .then(() => true)
    .catch(() => false)
}

/** La carpeta (o archivo) más alta de la ruta que aún no existe; `null` si existe. */
async function highestMissing(target: string): Promise<string | null> {
  if (await exists(target)) return null
  let missing = target
  for (;;) {
    const parent = path.dirname(missing)
    if (parent === missing || (await exists(parent))) return missing
    missing = parent
  }
}

/** Cuánto pesa (para no copiar carpetas enormes); corta al pasar el tope. */
async function measure(target: string) {
  const total = { bytes: 0, files: 0 }
  async function walk(current: string) {
    if (
      total.bytes > LIMITS.checkpointMaxBytes ||
      total.files > LIMITS.checkpointMaxFiles
    ) {
      return
    }
    const stats = await fs.lstat(current)
    if (!stats.isDirectory()) {
      total.bytes += stats.size
      total.files += 1
      return
    }
    for (const name of await fs.readdir(current)) {
      await walk(path.join(current, name))
    }
  }
  await walk(target).catch(() => {})
  return total
}
