import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import path from "node:path"

/*
 * `@archivo` en lo que escribes: Tab completa la ruta (archivos de la
 * carpeta, sin node_modules ni .git) y al enviar se adjunta su contenido
 * para que el modelo no tenga que leerlo.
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
const MAX_ATTACH_BYTES = 100_000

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

/** La `@palabra` que se está escribiendo al final, si hay. */
export function mentionAtEnd(text: string): string | null {
  const match = /(?:^|\s)@([^\s@]*)$/.exec(text)
  return match ? match[1] : null
}

const MENTION = /(?:^|\s)@([^\s@]+)/g

/**
 * Los archivos mencionados con @, leídos (texto, hasta 100 KB). Lo que no
 * existe o no es texto se deja como lo escribiste.
 */
export function attachMentions(text: string, folder: string) {
  const attached: { path: string; content: string }[] = []
  for (const [, raw] of text.matchAll(MENTION)) {
    const relative = raw.replace(/[.,;:)]+$/, "")
    const full = path.resolve(folder, relative)
    if (attached.some((item) => item.path === relative)) continue
    try {
      if (!existsSync(full) || !statSync(full).isFile()) continue
      if (statSync(full).size > MAX_ATTACH_BYTES) continue
      const content = readFileSync(full, "utf8")
      if (content.includes("\u0000")) continue
      attached.push({ path: relative, content })
    } catch {
      // Sin acceso: queda la mención.
    }
  }
  return attached
}

/** Los archivos adjuntos como texto para el modelo (vacío si no hay). */
export function attachmentText(text: string, folder: string): string {
  return attachMentions(text, folder)
    .map((file) => `<archivo ruta="${file.path}">\n${file.content}\n</archivo>`)
    .join("\n\n")
}
