import { readFileSync, readdirSync, statSync } from "node:fs"
import path from "node:path"
import { parse } from "yaml"
import { guardContext } from "../prompt/scan"

/*
 * Agentes y comandos propios, como en OpenCode y Claude Code: un .md por
 * cada uno, con frontmatter y el texto.
 *
 *   personales  <dataDir>/agents/*.md     <dataDir>/commands/*.md
 *   proyecto    <carpeta>/.mayo/agents/   <carpeta>/.mayo/commands/
 *
 * El nombre es el del archivo (`revisor.md` → «revisor»); si se repite, gana
 * el del proyecto. Lo del proyecto viene con la carpeta (un repo clonado):
 * pasa por el escáner de inyección antes de llegar al prompt.
 */

export type DefinitionSource = "personal" | "project"

export interface Definition {
  name: string
  source: DefinitionSource
  file: string
  front: Record<string, unknown>
  body: string
}

/** Tope de cada archivo (lo que pasa se ignora con el archivo). */
const MAX_BYTES = 64_000
const NAME = /^[a-z0-9][a-z0-9-]{0,47}$/

export function definitionDirs(
  kind: "agents" | "commands",
  dataDir: string,
  workspace: string | null
): { dir: string; source: DefinitionSource }[] {
  return [
    { dir: path.join(dataDir, kind), source: "personal" as const },
    ...(workspace
      ? [
          {
            dir: path.join(workspace, ".mayo", kind),
            source: "project" as const
          }
        ]
      : [])
  ]
}

/** Las definiciones de un tipo, una por nombre (el proyecto gana). */
export function readDefinitions(
  kind: "agents" | "commands",
  dataDir: string,
  workspace: string | null
): Definition[] {
  const byName = new Map<string, Definition>()
  for (const { dir, source } of definitionDirs(kind, dataDir, workspace)) {
    for (const definition of readDir(dir, source)) {
      byName.set(definition.name, definition)
    }
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
}

function readDir(dir: string, source: DefinitionSource): Definition[] {
  let names: string[]
  try {
    names = readdirSync(dir)
  } catch {
    return []
  }
  return names.flatMap((entry) => {
    if (!entry.toLowerCase().endsWith(".md")) return []
    const name = entry.slice(0, -3).toLowerCase()
    if (!NAME.test(name)) return []
    const file = path.join(dir, entry)
    try {
      const stats = statSync(file)
      if (!stats.isFile() || stats.size > MAX_BYTES) return []
      const { front, body } = splitFrontmatter(readFileSync(file, "utf8"))
      return [
        {
          name,
          source,
          file,
          front,
          body: source === "project" ? guardContext(file, body) : body
        }
      ]
    } catch {
      return []
    }
  })
}

export function splitFrontmatter(text: string): {
  front: Record<string, unknown>
  body: string
} {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!match) return { front: {}, body: text.trim() }
  let front: Record<string, unknown> = {}
  try {
    const parsed: unknown = parse(match[1] ?? "")
    if (parsed && typeof parsed === "object") {
      front = parsed as Record<string, unknown>
    }
  } catch {
    front = {}
  }
  return { front, body: (match[2] ?? "").trim() }
}

export const text = (value: unknown, max = 300) =>
  typeof value === "string" && value.trim()
    ? value.trim().slice(0, max)
    : undefined
