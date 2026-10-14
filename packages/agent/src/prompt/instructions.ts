// Ideas de opencode (session/instruction.ts) y hermes-agent (build_context_files_prompt,
// agent/subdirectory_hints.py), ambos MIT.
import { existsSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { AGENT_CONFIG } from "../config"
import { guardContext } from "./scan"

/*
 * Las instrucciones del proyecto que entran al prompt:
 *
 *   global     <userData>/AGENTS.md (Configuración → Asistente)
 *   proyecto   subiendo desde la carpeta de trabajo hasta la raíz del repo,
 *              el primero que exista de AGENTS.md → CLAUDE.md (el mismo
 *              formato que usan Codex, opencode y Claude Code)
 *   anidados   al leer un archivo de una subcarpeta con su propio AGENTS.md,
 *              se agrega al resultado como <recordatorio> (una vez por turno)
 *
 * Cada archivo pasa el escaneo de inyección y tiene tope (70% inicio + 20%
 * final si se pasa).
 */

export const INSTRUCTION_FILES = ["AGENTS.md", "CLAUDE.md"]

export interface InstructionSource {
  label: string
  file: string
  text: string
}

/** Global + proyecto, listos para el prompt. */
export function loadInstructions(
  workspace: string | null,
  globalFile: string | null,
  maxChars: number = AGENT_CONFIG.instructionsChars
): InstructionSource[] {
  const sources: InstructionSource[] = []
  if (globalFile && existsSync(globalFile)) {
    const text = readText(globalFile)
    if (text) {
      sources.push({ label: "Instrucciones para todo", file: globalFile, text })
    }
  }
  const project = workspace ? findProjectFile(workspace) : null
  if (project) {
    const text = readText(project)
    if (text) {
      sources.push({
        label: `Instrucciones del proyecto (${path.basename(project)})`,
        file: project,
        text
      })
    }
  }
  // El tope se reparte entre los archivos.
  const each = Math.floor(maxChars / Math.max(1, sources.length))
  return sources.map((source) => ({
    ...source,
    text: guardContext(source.file, clip(source.text, each))
  }))
}

/** El primer AGENTS.md / CLAUDE.md subiendo hasta la raíz del repo. */
export function findProjectFile(workspace: string): string | null {
  let dir = path.resolve(workspace)
  for (let depth = 0; depth < 12; depth++) {
    for (const name of INSTRUCTION_FILES) {
      const file = path.join(/*turbopackIgnore: true*/ dir, name)
      if (isFile(file)) return file
    }
    // La raíz del repo es el tope: más arriba ya no es este proyecto.
    if (existsSync(path.join(dir, ".git"))) return null
    const parent = path.dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
  return null
}

/**
 * Para `fs_read`: el AGENTS.md de la subcarpeta de un archivo (dentro del
 * proyecto, distinto del de la raíz) que todavía no se mostró en este turno.
 */
export function nestedInstructions(
  file: string,
  workspace: string | null,
  shown: Set<string>
): string | null {
  if (!workspace) return null
  const root = path.resolve(workspace)
  let dir = path.dirname(path.resolve(file))
  const inside = (candidate: string) =>
    candidate.toLowerCase().startsWith(root.toLowerCase() + path.sep)
  while (inside(dir)) {
    for (const name of INSTRUCTION_FILES) {
      const candidate = path.join(/*turbopackIgnore: true*/ dir, name)
      const key = candidate.toLowerCase()
      if (!isFile(candidate)) continue
      if (shown.has(key)) return null
      shown.add(key)
      const text = clip(readText(candidate), 6000)
      return `<recordatorio>Esta carpeta tiene instrucciones propias (${path.relative(root, candidate)}):\n${guardContext(candidate, text)}</recordatorio>`
    }
    dir = path.dirname(dir)
  }
  return null
}

/** Recorta dejando el 70% del inicio y el 20% del final. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text
  const head = Math.floor(max * 0.7)
  const tail = Math.floor(max * 0.2)
  return `${text.slice(0, head)}\n\n[… recortado: el archivo es más largo …]\n\n${text.slice(-tail)}`
}

function readText(file: string) {
  try {
    return readFileSync(file, "utf8").trim()
  } catch {
    return ""
  }
}

function isFile(file: string) {
  try {
    return statSync(file).isFile()
  } catch {
    return false
  }
}
