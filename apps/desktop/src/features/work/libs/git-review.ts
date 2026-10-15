import { sendToRecycleBin } from "@may-o/agent"
import { parsePatch } from "diff"
import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { readFile, readdir, realpath, stat } from "node:fs/promises"
import path from "node:path"
import "server-only"
import type {
  ReviewDiff,
  ReviewFile,
  ReviewHunk,
  ReviewList,
  TreeEntry
} from "../types"

/*
 * El panel de revisión de Work: lo que cambió en la carpeta del proyecto
 * contra el último commit (preparado o no, y los archivos nuevos), el diff de
 * cada archivo por bloques, y revertir un bloque o un archivo entero. Solo
 * con git. Revertir pasa por git (`apply -R`, `restore`); un archivo nuevo va
 * a la Papelera. Cada ruta que llega se comprueba contra la lista de cambios
 * o contra la carpeta: nada fuera del proyecto.
 */

const TIMEOUT_MS = 10_000
const MAX_FILES = 500
const MAX_DIFF_BYTES = 1_000_000
const MAX_PREVIEW_BYTES = 300_000
// El árbol vacío de git: la base de un repo sin commits.
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904"
const HIDDEN_DIRS = new Set([".git"])

export class ReviewError extends Error {}

/** Los archivos cambiados (`null`: la carpeta no es un repo de git). */
export async function listChanges(folder: string): Promise<ReviewList | null> {
  const status = await git(folder, [
    "status",
    "--porcelain=v2",
    "-z",
    "--untracked-files=all"
  ]).catch(() => null)
  if (status === null) return null
  const base = await baseRef(folder)
  const counts = await numstat(folder, base)

  const files: ReviewFile[] = []
  const entries = status.split("\0")
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index] ?? ""
    if (entry.startsWith("? ")) {
      const file = entry.slice(2)
      files.push({
        path: file,
        status: "untracked",
        additions: counts.get(file)?.additions ?? null,
        deletions: 0
      })
    } else if (entry.startsWith("1 ") || entry.startsWith("u ")) {
      const parts = entry.split(" ")
      const file = parts.slice(entry.startsWith("u ") ? 10 : 8).join(" ")
      files.push(withCounts(file, statusOf(parts[1] ?? ""), counts))
    } else if (entry.startsWith("2 ")) {
      // Renombrado: el origen viene en la entrada siguiente.
      const file = entry.split(" ").slice(9).join(" ")
      const from = entries[++index] ?? ""
      files.push({ ...withCounts(file, "renamed", counts), from })
    }
  }
  files.sort((a, b) => a.path.localeCompare(b.path))
  return {
    files: files.slice(0, MAX_FILES),
    truncated: files.length > MAX_FILES,
    initial: base === EMPTY_TREE
  }
}

/** El diff de un archivo cambiado, por bloques. */
export async function diffFile(
  folder: string,
  file: string
): Promise<ReviewDiff> {
  const change = await changed(folder, file)
  if (change.status === "untracked") {
    const text = await readText(path.join(folder, file))
    if (text === null) {
      return { path: file, status: change.status, binary: true, hunks: [] }
    }
    const lines = splitLines(text)
    return {
      path: file,
      status: change.status,
      binary: false,
      hunks: lines.length
        ? [
            hunk(
              `@@ -0,0 +1,${lines.length} @@`,
              lines.map((line) => `+${line}`)
            )
          ]
        : []
    }
  }
  const patch = await rawDiff(folder, file, change.from)
  if (/^Binary files /m.test(patch)) {
    return { path: file, status: change.status, binary: true, hunks: [] }
  }
  const [parsed] = parsePatch(patch)
  return {
    path: file,
    status: change.status,
    binary: false,
    hunks: (parsed?.hunks ?? []).map((item) =>
      hunk(
        `@@ -${item.oldStart},${item.oldLines} +${item.newStart},${item.newLines} @@`,
        item.lines
      )
    )
  }
}

/**
 * Deshace un bloque en el archivo. `id` es el que vio la persona: si el
 * archivo cambió desde entonces, no se toca y se pide actualizar.
 */
export async function revertHunk(folder: string, file: string, id: string) {
  const change = await changed(folder, file)
  if (change.status === "untracked" || change.status === "renamed") {
    throw new ReviewError(
      "Este archivo se revierte entero (es nuevo o se renombró)."
    )
  }
  const patch = await rawDiff(folder, file, change.from)
  const [parsed] = parsePatch(patch)
  const target = (parsed?.hunks ?? []).find(
    (item) =>
      hunk(
        `@@ -${item.oldStart},${item.oldLines} +${item.newStart},${item.newLines} @@`,
        item.lines
      ).id === id
  )
  if (!target) {
    throw new ReviewError("El archivo cambió: actualiza la revisión.")
  }
  const header = patch.split("\n").filter((line) => /^(---|\+\+\+) /.test(line))
  const single = [
    ...header,
    `@@ -${target.oldStart},${target.oldLines} +${target.newStart},${target.newLines} @@`,
    ...target.lines,
    ""
  ].join("\n")
  // Al revés sobre la carpeta (no toca lo preparado).
  await git(folder, ["apply", "-R", "--whitespace=nowarn", "-"], single).catch(
    (error: unknown) => {
      throw new ReviewError(
        `No se pudo revertir el bloque: ${error instanceof Error ? error.message : String(error)}`
      )
    }
  )
}

/** El archivo como en el último commit (uno nuevo, a la Papelera). */
export async function revertFile(folder: string, file: string) {
  const change = await changed(folder, file)
  const base = await baseRef(folder)
  const absolute = path.join(folder, file)
  if (change.status === "untracked") {
    await sendToRecycleBin(absolute, false)
    return
  }
  if (change.status === "added" || base === EMPTY_TREE) {
    // Preparado pero sin commit: sale del índice y el archivo a la Papelera.
    await git(folder, ["rm", "--cached", "-q", "--", literal(file)])
    if (await exists(absolute)) await sendToRecycleBin(absolute, false)
    return
  }
  if (change.status === "renamed" && change.from) {
    await git(folder, [
      "restore",
      "--source=HEAD",
      "--staged",
      "--worktree",
      "--",
      literal(change.from)
    ])
    await git(folder, ["rm", "--cached", "-q", "--", literal(file)])
    if (await exists(absolute)) await sendToRecycleBin(absolute, false)
    return
  }
  await git(folder, [
    "restore",
    "--source=HEAD",
    "--staged",
    "--worktree",
    "--",
    literal(file)
  ])
}

/** Una carpeta del proyecto (un nivel): carpetas primero. */
export async function listTree(
  folder: string,
  dir: string
): Promise<TreeEntry[]> {
  const absolute = await inside(folder, dir)
  const entries = await readdir(absolute, { withFileTypes: true })
  return entries
    .filter((entry) => !(entry.isDirectory() && HIDDEN_DIRS.has(entry.name)))
    .map((entry) => ({
      name: entry.name,
      path: toPosix(path.join(dir, entry.name)),
      dir: entry.isDirectory()
    }))
    .sort((a, b) =>
      a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1
    )
}

/** Un archivo del proyecto para verlo (texto, con tope). */
export async function previewFile(folder: string, file: string) {
  const absolute = await inside(folder, file)
  const info = await stat(absolute)
  if (!info.isFile()) throw new ReviewError("No es un archivo.")
  if (info.size > MAX_PREVIEW_BYTES) {
    return {
      path: file,
      text: null,
      reason: "Es demasiado grande para verlo aquí."
    }
  }
  const text = await readText(absolute)
  return text === null
    ? { path: file, text: null, reason: "Es un archivo binario." }
    : { path: file, text, reason: null }
}

// --- Ayudantes -----------------------------------------------------------------

function hunk(header: string, lines: string[]): ReviewHunk {
  const id = createHash("sha1")
    .update(header)
    .update("\n")
    .update(lines.join("\n"))
    .digest("hex")
    .slice(0, 16)
  return { id, header, lines }
}

function withCounts(
  file: string,
  status: ReviewFile["status"],
  counts: Map<string, { additions: number | null; deletions: number | null }>
): ReviewFile {
  const count = counts.get(file)
  return {
    path: file,
    status,
    additions: count?.additions ?? null,
    deletions: count?.deletions ?? null
  }
}

function statusOf(xy: string): ReviewFile["status"] {
  if (xy.includes("D")) return "deleted"
  if (xy.startsWith("A")) return "added"
  if (xy.includes("U")) return "conflict"
  return "modified"
}

/** Lo que dice `git status` de ese archivo; si no cambió, error. */
async function changed(folder: string, file: string) {
  const list = await listChanges(folder)
  if (!list) throw new ReviewError("Esta carpeta no es un repositorio de git.")
  const found = list.files.find((item) => item.path === file)
  if (!found) throw new ReviewError("Ese archivo ya no tiene cambios.")
  return found
}

async function baseRef(folder: string) {
  const head = await git(folder, ["rev-parse", "--verify", "-q", "HEAD"]).catch(
    () => ""
  )
  return head.trim() ? "HEAD" : EMPTY_TREE
}

async function numstat(folder: string, base: string) {
  const out = await git(folder, ["diff", "--numstat", "-z", "-M", base]).catch(
    () => ""
  )
  const counts = new Map<
    string,
    { additions: number | null; deletions: number | null }
  >()
  const parts = out.split("\0")
  for (let index = 0; index < parts.length; index++) {
    const [plus, minus, name] = (parts[index] ?? "").split("\t")
    if (plus === undefined || minus === undefined) continue
    // Renombrado: el nombre viene vacío y siguen origen y destino.
    const file = name ? name : ((index += 2), parts[index] ?? "")
    counts.set(file, {
      additions: plus === "-" ? null : Number(plus),
      deletions: minus === "-" ? null : Number(minus)
    })
  }
  return counts
}

async function rawDiff(folder: string, file: string, from?: string) {
  const base = await baseRef(folder)
  const out = await git(folder, [
    "diff",
    "--no-color",
    "--no-ext-diff",
    "-M",
    base,
    "--",
    ...(from ? [literal(from)] : []),
    literal(file)
  ])
  if (out.length > MAX_DIFF_BYTES) {
    throw new ReviewError("El diff es demasiado grande para mostrarlo aquí.")
  }
  return out
}

/** La ruta dentro de la carpeta (también la real, por enlaces), o error. */
async function inside(folder: string, relative: string) {
  const root = await realpath(folder)
  const absolute = path.resolve(root, relative || ".")
  const real = await realpath(absolute).catch(() => absolute)
  for (const candidate of [absolute, real]) {
    const rest = path.relative(root, candidate)
    if (rest.startsWith("..") || path.isAbsolute(rest)) {
      throw new ReviewError("Esa ruta está fuera del proyecto.")
    }
  }
  return absolute
}

async function readText(file: string) {
  const buffer = await readFile(file).catch(() => null)
  if (!buffer || buffer.subarray(0, 8000).includes(0)) return null
  return buffer.toString("utf8")
}

function splitLines(text: string) {
  if (!text) return []
  const lines = text.replace(/\r\n/g, "\n").split("\n")
  if (lines.at(-1) === "") lines.pop()
  return lines
}

async function exists(file: string) {
  return stat(file).then(
    () => true,
    () => false
  )
}

/** Sin comodines: git toma la ruta tal cual. */
function literal(file: string) {
  return `:(literal)${file}`
}

function toPosix(file: string) {
  return file.split(path.sep).join("/")
}

function git(folder: string, args: string[], input?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      "git",
      ["-c", "core.quotepath=false", "-c", "core.fsmonitor=false", ...args],
      {
        cwd: folder,
        timeout: TIMEOUT_MS,
        windowsHide: true,
        maxBuffer: 8 * 1024 * 1024,
        env: {
          ...process.env,
          GIT_OPTIONAL_LOCKS: "0",
          GIT_TERMINAL_PROMPT: "0",
          LC_ALL: "C"
        }
      },
      (error, stdout, stderr) => {
        if (error) reject(new Error(stderr.trim() || error.message))
        else resolve(stdout)
      }
    )
    if (input !== undefined) child.stdin?.end(input)
  })
}
