import { createTwoFilesPatch } from "diff"
import { promises as fs } from "node:fs"
import path from "node:path"
import { AGENT_CONFIG } from "../../config"
import {
  type PathContext,
  type ResolvedPath,
  isBlocked,
  resolvePath
} from "../../permissions/path-policy"
import { matchesGlob } from "./glob"
import { countMatches, replace } from "./replacers"

/*
 * Lo que el agente hace con archivos y carpetas. Cada operación recibe rutas
 * ya resueltas (path-policy) y se niega con las bloqueadas; los permisos los
 * decide quien la llama (fs-tools). Sin React ni Next: se prueba con una
 * carpeta temporal.
 */

const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  ".venv",
  "venv",
  "__pycache__",
  "$recycle.bin",
  "appdata"
])
const LIMITS = AGENT_CONFIG.tools
const BOM = String.fromCharCode(0xfeff)
const CRLF = "\r\n"
const LF = "\n"

export class WorkError extends Error {}

/** Resuelve y se niega si la ruta es del sistema o de red. */
export function target(raw: string, context: PathContext): ResolvedPath {
  const resolved = resolvePath(raw, context)
  if (resolved.blocked && context.jail && !isBlocked(resolved.path, context)) {
    throw new WorkError(
      `«${resolved.path}» está fuera de tu carpeta en este servidor: no la puedo tocar.`
    )
  }
  if (resolved.blocked) {
    throw new WorkError(
      `«${resolved.path}» es del sistema o de red: no la toco por seguridad.`
    )
  }
  return resolved
}

export async function listDir(dir: string, depth = 1) {
  const lines: string[] = []
  let count = 0
  async function walk(current: string, level: number, prefix: string) {
    if (count >= LIMITS.maxListEntries) return
    const entries = await fs.readdir(current, { withFileTypes: true })
    entries.sort((a, b) =>
      a.isDirectory() === b.isDirectory()
        ? a.name.localeCompare(b.name)
        : a.isDirectory()
          ? -1
          : 1
    )
    for (const entry of entries) {
      if (count >= LIMITS.maxListEntries) {
        lines.push(`${prefix}… (más elementos)`)
        return
      }
      count += 1
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) {
        lines.push(`${prefix}${entry.name}/`)
        if (level < depth && !SKIP_DIRS.has(entry.name.toLowerCase())) {
          await walk(full, level + 1, `${prefix}  `)
        }
      } else {
        const size = await fs
          .stat(full)
          .then((stats) => stats.size)
          .catch(() => 0)
        lines.push(`${prefix}${entry.name} (${formatSize(size)})`)
      }
    }
  }
  await walk(dir, 1, "")
  return { path: dir, entries: count, tree: lines.join("\n") || "(vacía)" }
}

export async function readText(
  file: string,
  offset = 1,
  limit: number = LIMITS.maxReadLines
) {
  const stats = await fs.stat(file)
  if (stats.isDirectory()) throw new WorkError("Es una carpeta: usa fs_list.")
  if (stats.size > LIMITS.maxReadBytes) {
    throw new WorkError(
      `Pesa ${formatSize(stats.size)}: es demasiado para leerlo entero. Busca con fs_grep.`
    )
  }
  const buffer = await fs.readFile(file)
  if (buffer.subarray(0, 8000).includes(0)) {
    throw new WorkError("Es un archivo binario (no es texto).")
  }
  const lines = buffer.toString("utf8").split(/\r?\n/)
  const start = Math.max(1, offset)
  const slice = lines.slice(start - 1, start - 1 + limit)
  return {
    path: file,
    totalLines: lines.length,
    from: start,
    to: start + slice.length - 1,
    content: slice.map((line, index) => `${start + index}\t${line}`).join("\n")
  }
}

export async function writeText(file: string, content: string) {
  const existed = await exists(file)
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(file, content, "utf8")
  return {
    path: file,
    created: !existed,
    bytes: Buffer.byteLength(content),
    lines: content.split(/\r?\n/).length
  }
}

/**
 * Cambia una parte de un archivo. Tolera espacios, sangría y escapes
 * distintos (replacers.ts), conserva los finales de línea y el BOM, y
 * devuelve el diff para la UI.
 */
export async function editText(
  file: string,
  oldText: string,
  newText: string,
  replaceAll = false
) {
  const raw = await fs.readFile(file, "utf8")
  const bom = raw.startsWith(BOM)
  const original = bom ? raw.slice(1) : raw
  const crlf = original.includes(CRLF)
  const normalized = original.replaceAll(CRLF, LF)
  const from = oldText.replaceAll(CRLF, LF)
  const to = newText.replaceAll(CRLF, LF)
  const updated = replace(normalized, from, to, replaceAll)
  const output = crlf ? updated.replaceAll(LF, CRLF) : updated
  await fs.writeFile(file, bom ? BOM + output : output, "utf8")
  return {
    path: file,
    replaced: replaceAll ? Math.max(1, countMatches(normalized, from)) : 1,
    ...fileDiff(file, normalized, updated)
  }
}

/** Varios cambios en orden sobre el mismo archivo: todos o ninguno. */
export async function multiEditText(
  file: string,
  edits: { oldText: string; newText: string; replaceAll?: boolean }[]
) {
  const raw = await fs.readFile(file, "utf8")
  const bom = raw.startsWith(BOM)
  const original = bom ? raw.slice(1) : raw
  const crlf = original.includes(CRLF)
  const normalized = original.replaceAll(CRLF, LF)
  let updated = normalized
  edits.forEach((edit, index) => {
    try {
      updated = replace(
        updated,
        edit.oldText.replaceAll(CRLF, LF),
        edit.newText.replaceAll(CRLF, LF),
        edit.replaceAll
      )
    } catch (error) {
      throw new WorkError(
        `Cambio ${index + 1}: ${(error as Error).message} (no se aplicó ninguno).`
      )
    }
  })
  const output = crlf ? updated.replaceAll(LF, CRLF) : updated
  await fs.writeFile(file, bom ? BOM + output : output, "utf8")
  return {
    path: file,
    edits: edits.length,
    ...fileDiff(file, normalized, updated)
  }
}

/** El diff unificado de un cambio, con cuántas líneas entran y salen. */
export function fileDiff(file: string, before: string, after: string) {
  const name = path.basename(file)
  const patch = createTwoFilesPatch(name, name, before, after, "", "", {
    context: 3
  })
  let additions = 0
  let deletions = 0
  for (const line of patch.split(LF).slice(2)) {
    if (line.startsWith("+") && !line.startsWith("+++")) additions += 1
    if (line.startsWith("-") && !line.startsWith("---")) deletions += 1
  }
  // El modelo no necesita un diff enorme: la UI lo muestra entero.
  return { diff: patch.slice(0, 20_000), additions, deletions }
}

export async function makeDir(dir: string) {
  const existed = await exists(dir)
  await fs.mkdir(dir, { recursive: true })
  return { path: dir, created: !existed }
}

export async function move(from: string, to: string) {
  if (!(await exists(from)))
    throw new WorkError("No existe lo que quieres mover.")
  const destination = (await isDir(to))
    ? path.join(to, path.basename(from))
    : to
  if (await exists(destination)) {
    throw new WorkError(`Ya existe «${destination}»: no lo sobrescribo.`)
  }
  await fs.mkdir(path.dirname(destination), { recursive: true })
  await fs
    .rename(from, destination)
    .catch(async (error: NodeJS.ErrnoException) => {
      // Entre unidades no se puede renombrar: copiar y quitar.
      if (error.code !== "EXDEV") throw error
      await fs.cp(from, destination, { recursive: true })
      await fs.rm(from, { recursive: true })
    })
  return { from, to: destination }
}

export async function copy(from: string, to: string) {
  if (!(await exists(from)))
    throw new WorkError("No existe lo que quieres copiar.")
  const destination = (await isDir(to))
    ? path.join(to, path.basename(from))
    : to
  if (await exists(destination)) {
    throw new WorkError(`Ya existe «${destination}»: no lo sobrescribo.`)
  }
  await fs.cp(from, destination, { recursive: true, errorOnExist: true })
  return { from, to: destination }
}

export async function findFiles(root: string, glob: string) {
  const results: string[] = []
  const deadline = Date.now() + LIMITS.searchBudgetMs
  await walkFiles(root, deadline, (file, relative) => {
    if (matchesGlob(relative, glob)) results.push(file)
    return results.length < LIMITS.maxSearchResults
  })
  return {
    root,
    pattern: glob,
    matches: results,
    truncated: results.length >= LIMITS.maxSearchResults
  }
}

export async function grepFiles(root: string, pattern: string, glob?: string) {
  let regex: RegExp
  try {
    regex = new RegExp(pattern, "i")
  } catch {
    throw new WorkError("La expresión regular no es válida.")
  }
  const matches: { file: string; line: number; text: string }[] = []
  const deadline = Date.now() + LIMITS.searchBudgetMs
  const files: string[] = []
  await walkFiles(root, deadline, (file, relative) => {
    if (!glob || matchesGlob(relative, glob)) files.push(file)
    return files.length < 5000
  })
  for (const file of files) {
    if (matches.length >= LIMITS.maxSearchResults || Date.now() > deadline)
      break
    const stats = await fs.stat(file).catch(() => null)
    if (!stats || stats.size > 1_000_000) continue
    const buffer = await fs.readFile(file).catch(() => null)
    if (!buffer || buffer.subarray(0, 8000).includes(0)) continue
    buffer
      .toString("utf8")
      .split(/\r?\n/)
      .forEach((text, index) => {
        if (matches.length < LIMITS.maxSearchResults && regex.test(text)) {
          matches.push({
            file,
            line: index + 1,
            text: text.trim().slice(0, 240)
          })
        }
      })
  }
  return {
    root,
    pattern,
    matches,
    truncated: matches.length >= LIMITS.maxSearchResults
  }
}

export async function info(target: string) {
  const stats = await fs.stat(target)
  return {
    path: target,
    type: stats.isDirectory() ? "carpeta" : "archivo",
    size: formatSize(stats.size),
    bytes: stats.size,
    modified: stats.mtime.toISOString(),
    created: stats.birthtime.toISOString()
  }
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`
}

async function walkFiles(
  root: string,
  deadline: number,
  visit: (file: string, relative: string) => boolean
) {
  let going = true
  async function walk(dir: string) {
    if (!going || Date.now() > deadline) return
    const entries = await fs
      .readdir(dir, { withFileTypes: true })
      .catch(() => [])
    for (const entry of entries) {
      if (!going) return
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name.toLowerCase())) await walk(full)
      } else {
        going = visit(full, path.relative(root, full))
      }
    }
  }
  await walk(root)
}

async function exists(file: string) {
  return fs.access(file).then(
    () => true,
    () => false
  )
}

async function isDir(file: string) {
  return fs.stat(file).then(
    (stats) => stats.isDirectory(),
    () => false
  )
}
