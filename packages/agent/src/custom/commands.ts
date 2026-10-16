import { readFileSync, statSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { resolvePath } from "../permissions/path-policy"
import { SUBAGENTS } from "../profiles/profiles"
import { guardContext } from "../prompt/scan"
import { findSkill, listLocalSkills } from "../skills/local-skills"
import { listCustomAgents } from "./agents"
import { type DefinitionSource, readDefinitions, text } from "./definitions"

/*
 * Comandos propios (`.mayo/commands/<nombre>.md`): `/nombre argumentos` en
 * Work, la TUI o el gateway se vuelve el texto del archivo antes de llegar
 * al modelo (lo guardado sigue siendo `/nombre …`).
 *
 *   ---
 *   description: Revisa el último commit        (lo ve el menú «/»)
 *   argument-hint: [archivo]                    (opcional)
 *   agent: revisor                              (opcional: lo hace ese subagente)
 *   ---
 *   Revisa $ARGUMENTS y mira @docs/estilo.md
 *
 * `$ARGUMENTS` = todo lo escrito tras el nombre; `$1`…`$9`, cada palabra
 * (con comillas para varias). Sin ninguno, los argumentos van al final.
 * `@ruta` (dentro de la carpeta de trabajo) agrega el archivo.
 */

export interface CustomCommand {
  name: string
  description: string
  argumentHint?: string
  template: string
  /** Un subagente (de May-O o propio) que hace el encargo. */
  agent?: string
  source: DefinitionSource
  file: string
}

/** Los que ya tienen las caras: un archivo con ese nombre no los tapa. */
export const RESERVED_COMMANDS = new Set([
  "help",
  "new",
  "sessions",
  "resume",
  "model",
  "mode",
  "undo",
  "init",
  "pr",
  "compact",
  "insights",
  "code",
  "assistant",
  "study",
  "plan",
  "doctor",
  "exit",
  "quit",
  "clear",
  "start",
  "stop",
  "sethome"
])

const MAX_FILE_BYTES = 100_000
const MAX_FILES = 10

export function listCustomCommands(
  dataDir: string,
  workspace: string | null
): CustomCommand[] {
  return readDefinitions("commands", dataDir, workspace).flatMap(
    ({ name, source, file, front, body }) =>
      RESERVED_COMMANDS.has(name) || !body
        ? []
        : [
            {
              name,
              description: text(front.description, 200) ?? `/${name}`,
              argumentHint: text(front["argument-hint"], 80),
              template: body,
              agent: text(front.agent, 48)?.toLowerCase(),
              source,
              file
            }
          ]
  )
}

/**
 * `/nombre args` → el texto para el modelo, o `null` si no es un comando
 * propio. `workspace` es la carpeta de trabajo (para los `@archivo`).
 */
export function expandCustomCommand(
  message: string,
  { dataDir, workspace }: { dataDir: string; workspace: string | null }
): { text: string; command: CustomCommand } | null {
  const match = /^\/([a-z0-9][a-z0-9-]*)(?:\s+([\s\S]*))?$/i.exec(
    message.trim()
  )
  if (!match) return null
  const command = listCustomCommands(dataDir, workspace).find(
    (item) => item.name === match[1]?.toLowerCase()
  )
  if (!command) return null

  const args = (match[2] ?? "").trim()
  const words = splitArgs(args)
  let used = false
  let body = command.template
    .replaceAll("$ARGUMENTS", () => {
      used = true
      return args
    })
    .replace(/\$([1-9])/g, (_, index: string) => {
      used = true
      return words[Number(index) - 1] ?? ""
    })
  if (!used && args) body = `${body}\n\n${args}`

  const attached = workspace ? attachFiles(body, workspace) : []
  if (attached.length > 0) body = `${body}\n\n${attached.join("\n\n")}`

  const agents = new Set<string>([
    ...SUBAGENTS,
    ...listCustomAgents(dataDir, workspace).map((agent) => agent.name)
  ])
  if (command.agent && agents.has(command.agent)) {
    body = delegateTo(command.agent, body)
  }
  return { text: body, command }
}

/** El encargo para que el agente principal lo pase a un subagente con `task`. */
function delegateTo(agent: string, body: string) {
  return `Delega este encargo con la herramienta task al agente «${agent}» (pásale el encargo completo, tal cual) y luego cuéntame su informe.\n\n<encargo>\n${body}\n</encargo>`
}

/**
 * `@agente encargo` al inicio del mensaje → el encargo para ese subagente
 * (de May-O o propio), o `null` si no empieza con un agente conocido.
 */
export function expandAgentMention(
  message: string,
  { dataDir, workspace }: { dataDir: string; workspace: string | null }
): { text: string; agent: string } | null {
  const match = /^@([a-z0-9][a-z0-9-]*)\s+([\s\S]+)$/i.exec(message.trim())
  if (!match) return null
  const agent = (match[1] ?? "").toLowerCase()
  const known = [
    ...SUBAGENTS,
    ...listCustomAgents(dataDir, workspace).map((item) => item.name)
  ]
  if (!known.includes(agent)) return null
  return { text: delegateTo(agent, (match[2] ?? "").trim()), agent }
}

/**
 * `/skill argumentos` → pedir que la cargue y la use, o `null` si no hay una
 * skill con ese nombre. Los comandos propios y los de las caras van antes.
 */
export function expandSkillCommand(
  message: string,
  { dataDir, workspace }: { dataDir: string; workspace: string | null }
): { text: string; skill: string } | null {
  const match = /^\/([a-z0-9][a-z0-9-]*)(?:\s+([\s\S]*))?$/i.exec(
    message.trim()
  )
  const name = (match?.[1] ?? "").toLowerCase()
  if (!match || RESERVED_COMMANDS.has(name)) return null
  const skill = findSkill(listLocalSkills(dataDir, workspace), name)
  if (!skill) return null
  const args = (match[2] ?? "").trim()
  return {
    text: `Usa la skill «${skill.name}»: cárgala con load_skill antes de empezar y sigue lo que dice.${args ? `\n\n${args}` : ""}`,
    skill: skill.name
  }
}

/** Palabras con comillas: `a "b c" d` → [a, b c, d]. */
function splitArgs(args: string): string[] {
  return [...args.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(
    (part) => part[1] ?? part[2] ?? part[3] ?? ""
  )
}

/** Los `@ruta` que son archivos de texto dentro de la carpeta de trabajo. */
function attachFiles(body: string, workspace: string): string[] {
  const root = path.resolve(workspace)
  const seen = new Set<string>()
  const blocks: string[] = []
  for (const found of body.matchAll(/(?:^|[\s(])@([\w./\\-]+[\w])/g)) {
    const raw = found[1] ?? ""
    // Como fs_read: dentro de la carpeta (también por enlaces), nada
    // bloqueado ni sensible (.env, claves): eso pide permiso, aquí no entra.
    const target = resolvePath(raw, { workspace: root, home: os.homedir() })
    if (!target.inside || target.blocked || target.sensitive) continue
    const file = target.path
    const relative = path.relative(root, file)
    if (seen.has(file) || blocks.length >= MAX_FILES) continue
    seen.add(file)
    try {
      const stats = statSync(file)
      if (!stats.isFile() || stats.size > MAX_FILE_BYTES) continue
      const buffer = readFileSync(file)
      if (buffer.subarray(0, 8000).includes(0)) continue
      const content = guardContext(raw, buffer.toString("utf8"))
      blocks.push(`<archivo ruta="${relative}">\n${content}\n</archivo>`)
    } catch {
      // No existe: queda como texto.
    }
  }
  return blocks
}
