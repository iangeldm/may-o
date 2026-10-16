import { execFileSync } from "node:child_process"
import { readFileSync, readdirSync, statSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { guardContext, resolvePath } from "@may-o/agent"

/*
 * `@` en lo que escribes: archivos y carpetas de donde corres `mayo` (sin
 * node_modules ni .git), `@diff` / `@staged` (lo que cambió en git) y los
 * agentes (`@explorar …`, eso lo resuelve el motor). Al enviar, el contenido
 * se adjunta para que el modelo no tenga que leerlo. Como fs_read: solo
 * dentro de la carpeta y nunca lo sensible (.env, claves).
 */

const SKIP = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  "coverage",
  ".turbo",
  "__pycache__",
  ".venv",
  "target"
])
const MAX_FILES = 5000
/** Lo máximo que se adjunta por mensaje, sumando todo. */
const BUDGET_BYTES = 100_000
/** Una carpeta: hasta tantas entradas en su árbol. */
const TREE_ENTRIES = 200
/** Dentro de una carpeta, solo los archivos chicos se leen enteros. */
const FOLDER_FILE_BYTES = 12_000

/** Las rutas relativas (con /) de los archivos de la carpeta, hasta un tope. */
export function listFiles(folder: string): string[] {
  const found: string[] = []
  const walk = (dir: string, prefix: string) => {
    let entries: import("node:fs").Dirent[]
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (found.length >= MAX_FILES) return
      if (SKIP.has(entry.name)) continue
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name
      if (entry.isDirectory()) walk(path.join(dir, entry.name), relative)
      else if (entry.isFile()) found.push(relative)
    }
  }
  walk(folder, "")
  return found
}

/** Las carpetas (con / al final) que tienen alguno de esos archivos. */
export function listFolders(files: string[]): string[] {
  const folders = new Set<string>()
  for (const file of files) {
    const parts = file.split("/")
    for (let index = 1; index < parts.length; index++) {
      folders.add(`${parts.slice(0, index).join("/")}/`)
    }
  }
  return [...folders].sort()
}

/** Las que calzan con lo escrito tras la @: primero las que empiezan igual. */
export function suggestFiles(files: string[], partial: string, limit = 6) {
  const needle = partial.toLowerCase()
  const scored = files
    .map((file) => {
      const lower = file.toLowerCase()
      const base = lower.split("/").pop() ?? lower
      const score = lower.startsWith(needle)
        ? 0
        : base.startsWith(needle)
          ? 1
          : lower.includes(needle)
            ? 2
            : -1
      return { file, score }
    })
    .filter((item) => item.score >= 0)
    .sort((a, b) => a.score - b.score || a.file.length - b.file.length)
  return scored.slice(0, limit).map((item) => item.file)
}

/** La `@palabra` que se está escribiendo justo antes del cursor, si hay. */
export function mentionAtEnd(text: string): string | null {
  const match = /(?:^|\s)@([^\s@]*)$/.exec(text)
  return match ? (match[1] ?? "") : null
}

const MENTION = /(?:^|\s)@([^\s@]+)/g

export interface Attached {
  path: string
  kind: "file" | "folder" | "git"
  content: string
}

/**
 * Lo mencionado con @, leído. Lo que no existe, no es texto, es sensible o
 * pasa del presupuesto se deja como lo escribiste.
 */
export function attachMentions(text: string, folder: string): Attached[] {
  const attached: Attached[] = []
  let budget = BUDGET_BYTES
  const add = (item: Attached) => {
    if (item.content.length > budget) return
    budget -= item.content.length
    attached.push(item)
  }
  for (const [, raw = ""] of text.matchAll(MENTION)) {
    const relative = raw.replace(/[.,;:)]+$/, "")
    if (attached.some((item) => item.path === relative)) continue
    if (relative === "diff" || relative === "staged") {
      const diff = gitDiff(folder, relative === "staged")
      if (diff) add({ path: relative, kind: "git", content: diff })
      continue
    }
    const target = safeTarget(relative, folder)
    if (!target) continue
    try {
      const info = statSync(target)
      if (info.isDirectory()) {
        add({
          path: relative.replace(/\/?$/, "/"),
          kind: "folder",
          content: folderText(target, Math.min(budget, BUDGET_BYTES / 2))
        })
      } else if (info.isFile() && info.size <= budget) {
        const content = readText(target)
        if (content !== null)
          add({
            path: relative,
            kind: "file",
            content: guardContext(relative, content)
          })
      }
    } catch {
      // Sin acceso: queda la mención.
    }
  }
  return attached
}

/** Los adjuntos como texto para el modelo (vacío si no hay). */
export function attachmentText(text: string, folder: string): string {
  return attachMentions(text, folder)
    .map((item) =>
      item.kind === "folder"
        ? `<carpeta ruta="${item.path}">\n${item.content}\n</carpeta>`
        : item.kind === "git"
          ? `<git ${item.path === "staged" ? "preparado" : "cambios"}>\n${item.content}\n</git>`
          : `<archivo ruta="${item.path}">\n${item.content}\n</archivo>`
    )
    .join("\n\n")
}

/** Solo dentro de la carpeta y nada bloqueado ni sensible. */
function safeTarget(relative: string, folder: string): string | null {
  const target = resolvePath(relative, {
    workspace: path.resolve(folder),
    home: os.homedir()
  })
  if (!target.inside || target.blocked || target.sensitive) return null
  return target.path
}

function readText(file: string): string | null {
  const buffer = readFileSync(file)
  if (buffer.subarray(0, 8000).includes(0)) return null
  return buffer.toString("utf8")
}

/** El árbol de una carpeta y el contenido de sus archivos chicos. */
function folderText(dir: string, budget: number): string {
  const files = listFiles(dir)
  const tree = files.slice(0, TREE_ENTRIES)
  const lines = [
    ...tree,
    ...(files.length > tree.length
      ? [`… y ${files.length - tree.length} archivos más`]
      : [])
  ]
  let used = lines.join("\n").length
  const blocks: string[] = []
  for (const file of tree) {
    const full = path.join(dir, file)
    try {
      if (statSync(full).size > FOLDER_FILE_BYTES) continue
      const target = safeTarget(file, dir)
      if (!target) continue
      const content = readText(target)
      if (content === null || used + content.length > budget) continue
      used += content.length
      blocks.push(
        `<archivo ruta="${file}">\n${guardContext(file, content)}\n</archivo>`
      )
    } catch {
      // Sin acceso: solo aparece en el árbol.
    }
  }
  return [lines.join("\n"), ...blocks].join("\n\n")
}

function gitDiff(folder: string, staged: boolean): string | null {
  try {
    const output = execFileSync(
      "git",
      ["diff", ...(staged ? ["--staged"] : []), "--no-color"],
      { cwd: folder, encoding: "utf8", timeout: 5000, maxBuffer: 2_000_000 }
    )
    return output.trim() ? output.slice(0, BUDGET_BYTES / 2) : null
  } catch {
    return null
  }
}
